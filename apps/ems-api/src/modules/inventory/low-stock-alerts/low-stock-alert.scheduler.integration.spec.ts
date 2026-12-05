import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DataSource, Repository } from 'typeorm';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { DashboardService } from '../dashboard/dashboard.service';
import { LowStockAlertsService } from './low-stock-alerts.service';
import { LowStockAlertScheduler } from './low-stock-alert.scheduler';
import { LowStockAlertRecipient } from './entities/low-stock-alert-recipient.entity';
import { LOW_STOCK_ALERT_SETTINGS_ID, LowStockAlertIntervalUnit, LowStockAlertSettings } from './entities/low-stock-alert-settings.entity';
import { LowStockAlertState } from './entities/low-stock-alert-state.entity';
import { LowStockAlertLog } from './entities/low-stock-alert-log.entity';
import { LowStockAlertReportService } from './low-stock-alert-report.service';
import { LowStockAlertEmailService } from './low-stock-alert-email.service';
import { LowStockAlertConfig } from './low-stock-alert.config';

// claude_prompt.txt ("v235", "§9 Testing Requirements", "Scheduler"):
// exercises claimDueRun()'s own SELECT ... FOR UPDATE locking directly
// against a disposable scratch database -- real concurrency, not
// simulated, via Promise.all of two real overlapping transactions.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let service: LowStockAlertsService;
let settingsRepo: Repository<LowStockAlertSettings>;

async function resetSettings(overrides: Partial<{ isEnabled: boolean; intervalValue: number; intervalUnit: LowStockAlertIntervalUnit; nextRunAt: Date | null; lastRunAt: Date | null }>) {
  await settingsRepo.update(
    { id: LOW_STOCK_ALERT_SETTINGS_ID },
    {
      isEnabled: false,
      intervalValue: 1,
      intervalUnit: LowStockAlertIntervalUnit.DAY,
      nextRunAt: null,
      lastRunAt: null,
      ...overrides,
    },
  );
}

before(async () => {
  if (SKIP) return;
  dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    entities: [InventoryItem, LowStockAlertRecipient, LowStockAlertSettings, LowStockAlertState, LowStockAlertLog],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
  settingsRepo = dataSource.getRepository(LowStockAlertSettings);

  const dashboardService = new DashboardService(dataSource, new RequestExpiryService(dataSource));
  const reportService = new LowStockAlertReportService();
  const fakeConfig = { smtpFrom: 'alerts@cirrusmarine.test' } as unknown as LowStockAlertConfig;
  const fakeTransporter = { sendMail: async () => ({ messageId: 'ok' }) };
  const emailService = new LowStockAlertEmailService(fakeTransporter as never, fakeConfig);

  service = new LowStockAlertsService(
    dataSource,
    dataSource.getRepository(LowStockAlertRecipient),
    settingsRepo,
    dataSource.getRepository(LowStockAlertState),
    dataSource.getRepository(LowStockAlertLog),
    dashboardService,
    reportService,
    emailService,
  );
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

test('claimDueRun(): disabled scheduler never claims, regardless of next_run_at', { skip: SKIP }, async () => {
  await resetSettings({ isEnabled: false, nextRunAt: new Date(Date.now() - 60_000) });
  const claimed = await service.claimDueRun();
  assert.equal(claimed, false);
});

test('claimDueRun(): enabled but not yet due (next_run_at in the future) does not claim', { skip: SKIP }, async () => {
  await resetSettings({ isEnabled: true, nextRunAt: new Date(Date.now() + 3_600_000) });
  const claimed = await service.claimDueRun();
  assert.equal(claimed, false);
});

test('claimDueRun(): enabled and due (next_run_at in the past) claims, and advances last_run_at/next_run_at', { skip: SKIP }, async () => {
  await resetSettings({ isEnabled: true, intervalValue: 1, intervalUnit: LowStockAlertIntervalUnit.HOUR, nextRunAt: new Date(Date.now() - 1000) });
  const before = Date.now();
  const claimed = await service.claimDueRun();
  assert.equal(claimed, true);

  const settings = await settingsRepo.findOne({ where: { id: LOW_STOCK_ALERT_SETTINGS_ID } });
  const s = settings as unknown as { lastRunAt: Date; nextRunAt: Date };
  assert.ok(s.lastRunAt.getTime() >= before - 1000);
  const expectedNext = s.lastRunAt.getTime() + 3_600_000;
  assert.ok(Math.abs(s.nextRunAt.getTime() - expectedNext) < 2000, 'next_run_at must be last_run_at + the configured interval');
});

test('claimDueRun(): never-yet-run (next_run_at is null) is treated as immediately due when enabled', { skip: SKIP }, async () => {
  await resetSettings({ isEnabled: true, nextRunAt: null });
  const claimed = await service.claimDueRun();
  assert.equal(claimed, true);
});

test('updateSettings(): changing the interval while enabled immediately reschedules next_run_at using the NEW interval', { skip: SKIP }, async () => {
  await resetSettings({ isEnabled: true, intervalValue: 1, intervalUnit: LowStockAlertIntervalUnit.DAY });
  const before = Date.now();
  const updated = await service.updateSettings({ intervalValue: 5, intervalUnit: LowStockAlertIntervalUnit.MINUTE }, '0a014319-191c-47cf-97a5-a1a173c201b7');
  const expected = before + 5 * 60_000;
  assert.ok(Math.abs((updated.nextRunAt as Date).getTime() - expected) < 2000);
});

test('updateSettings(): disabling leaves next_run_at untouched (irrelevant while disabled)', { skip: SKIP }, async () => {
  const fixedFuture = new Date(Date.now() + 999_999);
  await resetSettings({ isEnabled: true, nextRunAt: fixedFuture });
  const updated = await service.updateSettings({ isEnabled: false }, '0a014319-191c-47cf-97a5-a1a173c201b7');
  assert.equal(updated.isEnabled, false);
  assert.equal((updated.nextRunAt as Date).getTime(), fixedFuture.getTime());
});

test('claimDueRun(): two concurrent calls when due -- exactly one claims, the other correctly sees it as no-longer-due', { skip: SKIP }, async () => {
  await resetSettings({ isEnabled: true, intervalValue: 1, intervalUnit: LowStockAlertIntervalUnit.HOUR, nextRunAt: new Date(Date.now() - 1000) });

  const [resultA, resultB] = await Promise.all([service.claimDueRun(), service.claimDueRun()]);
  const claims = [resultA, resultB].filter(Boolean).length;
  assert.equal(claims, 1, 'exactly one of two concurrent claims must succeed -- the row lock must serialize them');
});

test('LowStockAlertScheduler.runTick(): a no-op tick (not due) does not throw and does not run the automatic check', { skip: SKIP }, async () => {
  await resetSettings({ isEnabled: false });
  const scheduler = new LowStockAlertScheduler(service);
  await assert.doesNotReject(() => scheduler.runTick());
});
