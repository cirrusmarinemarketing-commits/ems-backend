import { randomUUID } from 'crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { rethrowDbError } from '../../../common/db-error.util';
import { DashboardService } from '../dashboard/dashboard.service';
import { CreateLowStockAlertRecipientDto } from './dto/create-recipient.dto';
import { UpdateLowStockAlertRecipientDto } from './dto/update-recipient.dto';
import { UpdateLowStockAlertSettingsDto } from './dto/update-settings.dto';
import { LowStockAlertRecipient } from './entities/low-stock-alert-recipient.entity';
import { LOW_STOCK_ALERT_SETTINGS_ID, LowStockAlertIntervalUnit, LowStockAlertSettings } from './entities/low-stock-alert-settings.entity';
import { LowStockAlertState } from './entities/low-stock-alert-state.entity';
import { LowStockAlertDeliveryStatus, LowStockAlertLog, LowStockAlertType } from './entities/low-stock-alert-log.entity';
import { LowStockAlertEmailService } from './low-stock-alert-email.service';
import { LowStockAlertReportService, LowStockReportItem } from './low-stock-alert-report.service';

export type ManualSendResult = {
  totalRecipients: number;
  successfulDeliveries: number;
  failedDeliveries: number;
  reportGenerationStatus: 'success' | 'failed';
};

export type AutomaticRunResult = {
  itemCount: number;
  recipientsNotified: number;
  successCount: number;
  failureCount: number;
};

const INTERVAL_UNIT_MS: Record<LowStockAlertIntervalUnit, number> = {
  [LowStockAlertIntervalUnit.MINUTE]: 60_000,
  [LowStockAlertIntervalUnit.HOUR]: 3_600_000,
  [LowStockAlertIntervalUnit.DAY]: 86_400_000,
};

function intervalToMs(value: number, unit: LowStockAlertIntervalUnit): number {
  return value * INTERVAL_UNIT_MS[unit];
}

// claude_prompt.txt ("v235 -- Low-Stock Email Alerts Implementation"):
// the orchestrator. Low-stock detection is delegated entirely to
// DashboardService.getLowStockItems() (the existing, already-correct
// query, extracted this round -- "do not independently redefine the
// low-stock calculation"); PDF/CSV generation and email transport are
// each delegated to their own dedicated service, kept separate per this
// task's own §8 module architecture.
@Injectable()
export class LowStockAlertsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(LowStockAlertRecipient) private readonly recipientRepo: Repository<LowStockAlertRecipient>,
    @InjectRepository(LowStockAlertSettings) private readonly settingsRepo: Repository<LowStockAlertSettings>,
    @InjectRepository(LowStockAlertState) private readonly stateRepo: Repository<LowStockAlertState>,
    @InjectRepository(LowStockAlertLog) private readonly logRepo: Repository<LowStockAlertLog>,
    private readonly dashboardService: DashboardService,
    private readonly reportService: LowStockAlertReportService,
    private readonly emailService: LowStockAlertEmailService,
  ) {}

  // --- Recipients ---------------------------------------------------------

  listRecipients(): Promise<LowStockAlertRecipient[]> {
    return this.recipientRepo.find({ order: { createdAt: 'DESC' } });
  }

  async createRecipient(dto: CreateLowStockAlertRecipientDto): Promise<LowStockAlertRecipient> {
    try {
      const recipient = this.recipientRepo.create({ email: dto.email, isActive: dto.isActive ?? true });
      return await this.recipientRepo.save(recipient);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async updateRecipient(id: string, dto: UpdateLowStockAlertRecipientDto): Promise<LowStockAlertRecipient> {
    const existing = await this.recipientRepo.findOne({ where: { id } });
    if (!existing) throw new NotFoundException(`Low-stock alert recipient ${id} not found`);
    try {
      await this.recipientRepo.update(
        { id },
        {
          ...(dto.email !== undefined ? { email: dto.email } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
      );
    } catch (err) {
      rethrowDbError(err);
    }
    return (await this.recipientRepo.findOne({ where: { id } }))!;
  }

  // --- Settings -------------------------------------------------------------

  async getSettings(): Promise<LowStockAlertSettings> {
    return this.getSettingsRowOrThrow();
  }

  private async getSettingsRowOrThrow(): Promise<LowStockAlertSettings> {
    const row = await this.settingsRepo.findOne({ where: { id: LOW_STOCK_ALERT_SETTINGS_ID } });
    if (!row) throw new Error('Low-stock alert settings row is missing -- migration 1796185000000 was not applied correctly.');
    return row;
  }

  // claude_prompt.txt ("v235", "the interval must be configurable through
  // the API without requiring a backend redeployment"): any update that
  // leaves is_enabled = true recomputes next_run_at = now + the (possibly
  // just-changed) interval, so a new cadence takes effect starting from
  // this call, not from whatever next_run_at the previous interval had
  // already scheduled.
  async updateSettings(dto: UpdateLowStockAlertSettingsDto, updatedBy: string): Promise<LowStockAlertSettings> {
    const existing = await this.getSettingsRowOrThrow();
    const isEnabled = dto.isEnabled ?? existing.isEnabled;
    const intervalValue = dto.intervalValue ?? existing.intervalValue;
    const intervalUnit = dto.intervalUnit ?? existing.intervalUnit;
    const nextRunAt = isEnabled ? new Date(Date.now() + intervalToMs(intervalValue, intervalUnit)) : existing.nextRunAt;

    await this.settingsRepo.update({ id: LOW_STOCK_ALERT_SETTINGS_ID }, { isEnabled, intervalValue, intervalUnit, nextRunAt, updatedBy });
    return this.getSettingsRowOrThrow();
  }

  // claude_prompt.txt ("v235", "Scheduling"): the concurrency-control
  // mechanism -- `SELECT ... FOR UPDATE` on the singleton settings row,
  // same established row-locking pattern this codebase already uses
  // (job-parts.service.ts's assertSufficientStockLocked). Whichever
  // caller's transaction acquires the lock first advances next_run_at
  // before releasing it; a concurrent second caller blocks until the
  // first commits, then re-reads the now-advanced next_run_at and
  // correctly finds it "not due" -- this is what prevents two concurrent
  // scheduler ticks (or a scheduler tick racing another instance) from
  // both deciding to run the same cycle.
  async claimDueRun(): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const rows: {
        is_enabled: boolean;
        interval_value: number;
        interval_unit: LowStockAlertIntervalUnit;
        next_run_at: string | null;
      }[] = await manager.query(
        `SELECT is_enabled, interval_value, interval_unit, next_run_at FROM inventory.low_stock_alert_settings WHERE id = $1 FOR UPDATE`,
        [LOW_STOCK_ALERT_SETTINGS_ID],
      );
      const row = rows[0];
      if (!row || !row.is_enabled) return false;

      const now = new Date();
      const due = row.next_run_at === null || new Date(row.next_run_at) <= now;
      if (!due) return false;

      const nextRunAt = new Date(now.getTime() + intervalToMs(row.interval_value, row.interval_unit));
      await manager.query(`UPDATE inventory.low_stock_alert_settings SET last_run_at = $1, next_run_at = $2 WHERE id = $3`, [
        now,
        nextRunAt,
        LOW_STOCK_ALERT_SETTINGS_ID,
      ]);
      return true;
    });
  }

  // --- Low-stock items / status / logs --------------------------------------

  getCurrentLowStockItems(): Promise<LowStockReportItem[]> {
    return this.dashboardService.getLowStockItems();
  }

  async listLogs(page = 1, limit = 20): Promise<{ data: LowStockAlertLog[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    const [data, total] = await this.logRepo.findAndCount({
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getStatus(): Promise<{
    settings: LowStockAlertSettings;
    openLowStockEpisodes: number;
    recipients: { total: number; active: number };
    deliveryLogCounts: { pending: number; sent: number; failed: number };
  }> {
    const settings = await this.getSettingsRowOrThrow();
    const openLowStockEpisodes = await this.stateRepo.count({ where: { isLowStock: true } });
    const total = await this.recipientRepo.count();
    const active = await this.recipientRepo.count({ where: { isActive: true } });
    const statusCounts: { delivery_status: LowStockAlertDeliveryStatus; count: string }[] = await this.dataSource.query(
      `SELECT delivery_status, COUNT(*)::text AS count FROM inventory.low_stock_alert_logs GROUP BY delivery_status`,
    );
    const counts = { pending: 0, sent: 0, failed: 0 };
    for (const row of statusCounts) counts[row.delivery_status] = Number(row.count);
    return { settings, openLowStockEpisodes, recipients: { total, active }, deliveryLogCounts: counts };
  }

  // --- Episode tracking (automatic path only) --------------------------------

  // claude_prompt.txt ("v235", "Episode tracking" / "Recovery
  // detection"): opens a new episode for any currently low-stock item not
  // already tracked as low, and independently queries every item still
  // marked is_low_stock = true in the database to detect recovery -- "do
  // not rely exclusively on the current low-stock result set" -- rather
  // than only diffing within the current query's own rows.
  private async transitionEpisodes(currentItemIds: Set<string>): Promise<void> {
    const now = new Date();
    for (const itemId of currentItemIds) {
      const existing = await this.stateRepo.findOne({ where: { itemId } });
      if (!existing || !existing.isLowStock) {
        await this.stateRepo.save(
          this.stateRepo.create({ itemId, isLowStock: true, episodeId: randomUUID(), episodeStartedAt: now, recoveredAt: null }),
        );
      }
    }

    const previouslyLow = await this.stateRepo.find({ where: { isLowStock: true } });
    for (const state of previouslyLow) {
      if (!currentItemIds.has(state.itemId)) {
        await this.stateRepo.update({ itemId: state.itemId }, { isLowStock: false, recoveredAt: now });
      }
    }
  }

  // claude_prompt.txt ("v235", "Automatic delivery"): for each active
  // recipient, an item only counts as "pending" for them if no
  // successful AUTOMATIC log already exists for (item, item's CURRENT
  // episode, that recipient) -- items/episodes they were already
  // successfully notified about are excluded, so a recipient with
  // nothing new pending is skipped entirely this run ("never resend...
  // while the item remains in the same episode").
  private async getPendingByRecipient(
    items: LowStockReportItem[],
    episodeByItemId: Map<string, string>,
  ): Promise<{ recipient: LowStockAlertRecipient; pendingItemIds: string[] }[]> {
    const activeRecipients = await this.recipientRepo.find({ where: { isActive: true } });
    if (activeRecipients.length === 0 || items.length === 0) return [];

    const pairs = items.map((item) => ({ itemId: item.partId, episodeId: episodeByItemId.get(item.partId)! }));
    const values = pairs.map((_, i) => `($${i * 2 + 1}::uuid, $${i * 2 + 2}::uuid)`).join(', ');
    const params = pairs.flatMap((p) => [p.itemId, p.episodeId]);
    const sentRows: { item_id: string; recipient_email: string }[] = await this.dataSource.query(
      `SELECT item_id, recipient_email FROM inventory.low_stock_alert_logs
       WHERE alert_type = 'automatic' AND delivery_status = 'sent'
         AND (item_id, episode_id) IN (${values})`,
      params,
    );
    const sentKey = (itemId: string, email: string) => `${itemId}::${email.toLowerCase()}`;
    const sentSet = new Set(sentRows.map((r) => sentKey(r.item_id, r.recipient_email)));

    const result: { recipient: LowStockAlertRecipient; pendingItemIds: string[] }[] = [];
    for (const recipient of activeRecipients) {
      const pendingItemIds = items.filter((item) => !sentSet.has(sentKey(item.partId, recipient.email))).map((item) => item.partId);
      if (pendingItemIds.length > 0) result.push({ recipient, pendingItemIds });
    }
    return result;
  }

  // claude_prompt.txt ("v235", "Scheduler"): called only after
  // claimDueRun() has already returned true for this tick -- performs
  // episode transitions/recovery unconditionally (even when there is
  // nothing to send), then sends to whichever active recipients still
  // have at least one pending item.
  async runAutomaticCheck(): Promise<AutomaticRunResult> {
    const items = await this.dashboardService.getLowStockItems();
    const currentItemIds = new Set(items.map((item) => item.partId));
    await this.transitionEpisodes(currentItemIds);

    if (items.length === 0) {
      return { itemCount: 0, recipientsNotified: 0, successCount: 0, failureCount: 0 };
    }

    const states = await this.stateRepo.find({ where: { itemId: In([...currentItemIds]) } });
    const episodeByItemId = new Map(states.map((s) => [s.itemId, s.episodeId!]));

    const pendingByRecipient = await this.getPendingByRecipient(items, episodeByItemId);
    if (pendingByRecipient.length === 0) {
      return { itemCount: items.length, recipientsNotified: 0, successCount: 0, failureCount: 0 };
    }

    const report = await this.reportService.generate(items);
    const subject = `Cirrus Marine — Low-Stock Alert (${items.length} item${items.length === 1 ? '' : 's'})`;
    const html = `<p>Attached is the current low-stock report (${items.length} item(s)).</p>`;
    const attachments = [
      { filename: 'Low-Stock-Report.pdf', content: report.pdf, contentType: 'application/pdf' },
      { filename: 'Low-Stock-Report.csv', content: report.csv, contentType: 'text/csv' },
    ];

    let successCount = 0;
    let failureCount = 0;
    for (const { recipient, pendingItemIds } of pendingByRecipient) {
      const result = await this.emailService.sendReportEmail(recipient.email, subject, html, attachments);
      let deliveryStatus: LowStockAlertDeliveryStatus;
      let sentAt: Date | null;
      let errorMessage: string | null;
      if (result.success) {
        deliveryStatus = LowStockAlertDeliveryStatus.SENT;
        sentAt = new Date();
        errorMessage = null;
      } else {
        deliveryStatus = LowStockAlertDeliveryStatus.FAILED;
        sentAt = null;
        errorMessage = 'errorMessage' in result ? result.errorMessage : 'Unknown delivery failure';
      }
      for (const itemId of pendingItemIds) {
        await this.logRepo.save(
          this.logRepo.create({
            itemId,
            episodeId: episodeByItemId.get(itemId)!,
            recipientEmail: recipient.email,
            alertType: LowStockAlertType.AUTOMATIC,
            deliveryStatus,
            sentAt,
            errorMessage,
          }),
        );
      }
      result.success ? (successCount += 1) : (failureCount += 1);
    }

    return { itemCount: items.length, recipientsNotified: pendingByRecipient.length, successCount, failureCount };
  }

  // --- Manual send ------------------------------------------------------------

  // claude_prompt.txt ("v235", "Manual sending"): completely independent
  // of automatic episode state -- never reads or writes
  // low_stock_alert_states, never touches next_run_at, sends to every
  // active recipient unconditionally (no pending-filter), and logs with
  // alert_type = 'manual', which the automatic eligibility query above
  // never looks at -- a manual send can never suppress a future automatic
  // alert, and is itself never blocked by prior automatic sends.
  async sendManual(): Promise<ManualSendResult> {
    const items = await this.dashboardService.getLowStockItems();
    const activeRecipients = await this.recipientRepo.find({ where: { isActive: true } });

    let report;
    try {
      report = await this.reportService.generate(items);
    } catch {
      return { totalRecipients: activeRecipients.length, successfulDeliveries: 0, failedDeliveries: 0, reportGenerationStatus: 'failed' };
    }

    const existingStates = await this.stateRepo.find({ where: { itemId: In(items.map((item) => item.partId)) } });
    const episodeByItemId = new Map(existingStates.map((s) => [s.itemId, s.episodeId]));

    const subject = `Cirrus Marine — Low-Stock Report (Manual) — ${items.length} item${items.length === 1 ? '' : 's'}`;
    const html = `<p>Attached is the current low-stock report (${items.length} item(s)), sent manually.</p>`;
    const attachments = [
      { filename: 'Low-Stock-Report.pdf', content: report.pdf, contentType: 'application/pdf' },
      { filename: 'Low-Stock-Report.csv', content: report.csv, contentType: 'text/csv' },
    ];

    let successfulDeliveries = 0;
    let failedDeliveries = 0;
    for (const recipient of activeRecipients) {
      const result = await this.emailService.sendReportEmail(recipient.email, subject, html, attachments);
      let deliveryStatus: LowStockAlertDeliveryStatus;
      let sentAt: Date | null;
      let errorMessage: string | null;
      if (result.success) {
        deliveryStatus = LowStockAlertDeliveryStatus.SENT;
        sentAt = new Date();
        errorMessage = null;
      } else {
        deliveryStatus = LowStockAlertDeliveryStatus.FAILED;
        sentAt = null;
        errorMessage = 'errorMessage' in result ? result.errorMessage : 'Unknown delivery failure';
      }
      for (const item of items) {
        // A manual send logs against the item's real current episode id
        // when one exists (for log correlation/readability) but never
        // creates one -- an item that has never gone through automatic
        // processing yet (no low_stock_alert_states row) gets a fresh,
        // never-persisted uuid here purely to satisfy the logs table's
        // own NOT NULL episode_id column; it is not written to
        // low_stock_alert_states, so this never "creates an automatic
        // alert episode."
        const episodeId = episodeByItemId.get(item.partId) ?? randomUUID();
        await this.logRepo.save(
          this.logRepo.create({
            itemId: item.partId,
            episodeId,
            recipientEmail: recipient.email,
            alertType: LowStockAlertType.MANUAL,
            deliveryStatus,
            sentAt,
            errorMessage,
          }),
        );
      }
      result.success ? (successfulDeliveries += 1) : (failedDeliveries += 1);
    }

    return { totalRecipients: activeRecipients.length, successfulDeliveries, failedDeliveries, reportGenerationStatus: 'success' };
  }
}
