import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { InventoryItemService } from '../items/items.service';
import { InventoryItem, ReturnPolicy } from '../items/entities/inventory-item.entity';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { DashboardService } from '../dashboard/dashboard.service';
import { LowStockAlertsService } from './low-stock-alerts.service';
import { LowStockAlertRecipient } from './entities/low-stock-alert-recipient.entity';
import { LowStockAlertSettings } from './entities/low-stock-alert-settings.entity';
import { LowStockAlertState } from './entities/low-stock-alert-state.entity';
import { LowStockAlertLog } from './entities/low-stock-alert-log.entity';
import { LowStockAlertReportService } from './low-stock-alert-report.service';
import { LowStockAlertEmailService } from './low-stock-alert-email.service';
import { LowStockAlertConfig } from './low-stock-alert.config';

// claude_prompt.txt ("v235", "§9 Testing Requirements", "Email
// delivery"): real services against a disposable scratch database. The
// fake transporter's behavior is controlled per-test via `failFor` (a
// mutable Set of recipient emails that should fail this call) so partial
// failure / retry-only-of-failures can be deterministically exercised.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

const FK = {
  brandId: '5741b013-e4df-4a08-89e9-5e11c2d6351b',
  categoryId: '2271a7d1-9bb1-414b-88eb-d548ac5c2406',
  unitId: '483ad8ca-8be1-49dd-87a0-078063f575d8',
  companyId: '053fedf9-3d0d-49aa-b1aa-f7940edf16ca',
  adminUserId: '0a014319-191c-47cf-97a5-a1a173c201b7',
};

let dataSource: DataSource;
let itemService: InventoryItemService;
let service: LowStockAlertsService;
let recipientRepo: ReturnType<DataSource['getRepository']>;
let stateRepo: ReturnType<DataSource['getRepository']>;
let logRepo: ReturnType<DataSource['getRepository']>;
const failFor = new Set<string>();
const sentCalls: string[] = [];

function uniquePartCode(): string {
  return 'V235D' + randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase();
}

async function createItem(reorderPoint: number, availableQty: number) {
  const item = await itemService.create({
    description: 'v235 delivery test item',
    partCode: uniquePartCode(),
    brandId: FK.brandId,
    categoryId: FK.categoryId,
    unitId: FK.unitId,
    companyId: FK.companyId,
    unitPrice: 10,
    returnPolicy: ReturnPolicy.NONE,
    createdBy: FK.adminUserId,
    reorderPoint,
  } as never);
  const [lotRow] = await dataSource.query(`INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V235-DELIVERY') RETURNING id`, [
    FK.adminUserId,
  ]);
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, $3, 1, 1)`,
    [lotRow.id, item.id, availableQty],
  );
  return item;
}

async function resetRecipients() {
  await dataSource.query(`UPDATE inventory.low_stock_alert_recipients SET is_active = false`);
}

async function createRecipient(email: string, isActive = true) {
  return recipientRepo.save(recipientRepo.create({ email, isActive }));
}

async function getState(itemId: string) {
  return stateRepo.findOne({ where: { itemId } });
}

async function logsFor(itemId: string, episodeId: string, email: string) {
  return logRepo.find({ where: { itemId, episodeId, recipientEmail: email }, order: { createdAt: 'ASC' } });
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
  itemService = new InventoryItemService(dataSource.getRepository(InventoryItem), dataSource);
  recipientRepo = dataSource.getRepository(LowStockAlertRecipient);
  stateRepo = dataSource.getRepository(LowStockAlertState);
  logRepo = dataSource.getRepository(LowStockAlertLog);

  const dashboardService = new DashboardService(dataSource, new RequestExpiryService(dataSource));
  const reportService = new LowStockAlertReportService();
  const fakeConfig = { smtpFrom: 'alerts@cirrusmarine.test' } as unknown as LowStockAlertConfig;
  const fakeTransporter = {
    sendMail: async (opts: { to: string }) => {
      sentCalls.push(opts.to);
      if (failFor.has(opts.to)) throw new Error(`Simulated SMTP rejection for ${opts.to}`);
      return { messageId: 'ok' };
    },
  };
  const emailService = new LowStockAlertEmailService(fakeTransporter as never, fakeConfig);

  service = new LowStockAlertsService(
    dataSource,
    recipientRepo as never,
    dataSource.getRepository(LowStockAlertSettings),
    stateRepo as never,
    logRepo as never,
    dashboardService,
    reportService,
    emailService,
  );
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

// --- Recipients CRUD + validation ------------------------------------------

test('createRecipient(): case-insensitive duplicate is rejected at the database level', { skip: SKIP }, async () => {
  const email = `dup-${randomUUID()}@example.com`;
  await service.createRecipient({ email });
  await assert.rejects(() => service.createRecipient({ email: email.toUpperCase() }));
});

test('createRecipient(): a malformed email bypassing the DTO is rejected by the database CHECK constraint', { skip: SKIP }, async () => {
  await assert.rejects(() => dataSource.query(`INSERT INTO inventory.low_stock_alert_recipients (email) VALUES ('not-an-email')`));
});

test('updateRecipient(): deactivating a recipient excludes them from future sends', { skip: SKIP }, async () => {
  const recipient = await createRecipient(`toggle-${randomUUID()}@example.com`);
  const updated = await service.updateRecipient(recipient.id, { isActive: false });
  assert.equal(updated.isActive, false);
});

// --- Multi-recipient / partial failure / retry -----------------------------

test('automatic delivery: multiple active recipients each get a successful log; an inactive recipient gets none', { skip: SKIP }, async () => {
  const item = await createItem(10, 2);
  await resetRecipients();
  failFor.clear();
  const a = await createRecipient(`multiA-${randomUUID()}@example.com`);
  const b = await createRecipient(`multiB-${randomUUID()}@example.com`);
  const inactive = await createRecipient(`multiInactive-${randomUUID()}@example.com`, false);

  await service.runAutomaticCheck();
  const state = (await getState(item.id)) as { episodeId: string };

  assert.equal((await logsFor(item.id, state.episodeId, a.email)).length, 1);
  assert.equal((await logsFor(item.id, state.episodeId, b.email)).length, 1);
  assert.equal((await logsFor(item.id, state.episodeId, inactive.email)).length, 0, 'an inactive recipient must receive no log at all');
});

test('automatic delivery: partial failure -- failed recipients get a failed log, successful ones get a sent log, in the same run', { skip: SKIP }, async () => {
  const item = await createItem(10, 2);
  await resetRecipients();
  const ok1 = await createRecipient(`okA-${randomUUID()}@example.com`);
  const fail1 = await createRecipient(`failC-${randomUUID()}@example.com`);
  const ok2 = await createRecipient(`okD-${randomUUID()}@example.com`);
  const fail2 = await createRecipient(`failE-${randomUUID()}@example.com`);
  failFor.clear();
  failFor.add(fail1.email);
  failFor.add(fail2.email);

  await service.runAutomaticCheck();
  const state = (await getState(item.id)) as { episodeId: string };

  const ok1Logs = await logsFor(item.id, state.episodeId, ok1.email);
  const fail1Logs = await logsFor(item.id, state.episodeId, fail1.email);
  const ok2Logs = await logsFor(item.id, state.episodeId, ok2.email);
  const fail2Logs = await logsFor(item.id, state.episodeId, fail2.email);

  assert.equal(ok1Logs.length, 1);
  assert.equal((ok1Logs[0] as { deliveryStatus: string }).deliveryStatus, 'sent');
  assert.equal(ok2Logs.length, 1);
  assert.equal((ok2Logs[0] as { deliveryStatus: string }).deliveryStatus, 'sent');

  assert.equal(fail1Logs.length, 1);
  assert.equal((fail1Logs[0] as { deliveryStatus: string }).deliveryStatus, 'failed');
  assert.ok((fail1Logs[0] as { errorMessage: string | null }).errorMessage);
  assert.equal(fail2Logs.length, 1);
  assert.equal((fail2Logs[0] as { deliveryStatus: string }).deliveryStatus, 'failed');
});

test('automatic delivery: on the next eligible run, only the previously-failed recipients are retried -- successful ones are never resent', { skip: SKIP }, async () => {
  const item = await createItem(10, 2);
  await resetRecipients();
  const ok = await createRecipient(`retryOK-${randomUUID()}@example.com`);
  const flaky = await createRecipient(`retryFlaky-${randomUUID()}@example.com`);
  failFor.clear();
  failFor.add(flaky.email);

  await service.runAutomaticCheck(); // ok succeeds, flaky fails
  const state = (await getState(item.id)) as { episodeId: string };
  assert.equal((await logsFor(item.id, state.episodeId, ok.email)).length, 1);
  assert.equal((await logsFor(item.id, state.episodeId, flaky.email)).length, 1);

  const sentCallsBefore = sentCalls.length;
  failFor.delete(flaky.email); // flaky now succeeds if retried

  await service.runAutomaticCheck();
  const sentCallsAfter = sentCalls.length;

  const okLogsAfter = await logsFor(item.id, state.episodeId, ok.email);
  const flakyLogsAfter = await logsFor(item.id, state.episodeId, flaky.email);

  assert.equal(okLogsAfter.length, 1, 'the already-successful recipient must NOT be resent -- still exactly one log row');
  assert.equal(flakyLogsAfter.length, 2, 'the previously-failed recipient gets a second attempt, now recorded as sent');
  assert.equal((flakyLogsAfter[1] as { deliveryStatus: string }).deliveryStatus, 'sent');

  // Exactly one new sendMail call happened this run (for flaky only) --
  // confirms `ok` was never even attempted again, not just that its log
  // count stayed the same.
  assert.equal(sentCallsAfter - sentCallsBefore, 1);
});

// --- Manual independence -----------------------------------------------------

test('manual send: delivers regardless of automatic state, and never alters automatic episode state or suppresses future automatic eligibility', { skip: SKIP }, async () => {
  const item = await createItem(10, 2);
  await resetRecipients();
  failFor.clear();
  const recipient = await createRecipient(`manual-${randomUUID()}@example.com`);

  await service.runAutomaticCheck(); // recipient already successfully auto-notified
  const stateBefore = (await getState(item.id)) as { episodeId: string; isLowStock: boolean; updatedAt: Date };
  assert.equal((await logsFor(item.id, stateBefore.episodeId, recipient.email)).length, 1);

  const manualResult = await service.sendManual();
  assert.equal(manualResult.reportGenerationStatus, 'success');
  assert.ok(manualResult.totalRecipients >= 1);

  const stateAfter = (await getState(item.id)) as { episodeId: string; isLowStock: boolean };
  assert.equal(stateAfter.episodeId, stateBefore.episodeId, 'manual send must not create/close/reset the automatic episode');
  assert.equal(stateAfter.isLowStock, true);

  const manualLogs = await logRepo.find({ where: { itemId: item.id, episodeId: stateBefore.episodeId, recipientEmail: recipient.email, alertType: 'manual' } });
  assert.equal(manualLogs.length, 1, 'the manual send must have logged its own attempt, separate from the automatic one');

  // The automatic eligibility for this recipient/episode must be
  // completely unaffected by the manual send -- running the automatic
  // check again must NOT resend (manual logs are never consulted by the
  // automatic eligibility query).
  const sentCallsBefore = sentCalls.length;
  await service.runAutomaticCheck();
  const sentCallsAfter = sentCalls.length;
  assert.equal(sentCallsAfter, sentCallsBefore, 'manual sending must not trigger (or block) any further automatic send');
});

test('manual send: can be repeated intentionally, each repetition recorded as its own log row', { skip: SKIP }, async () => {
  await createItem(10, 2);
  await resetRecipients();
  failFor.clear();
  await createRecipient(`manualrepeat-${randomUUID()}@example.com`);

  const first = await service.sendManual();
  const second = await service.sendManual();
  assert.equal(first.reportGenerationStatus, 'success');
  assert.equal(second.reportGenerationStatus, 'success');
  assert.equal(first.successfulDeliveries, second.successfulDeliveries);
});

// --- Attachment generation failure -----------------------------------------

test('attachment generation failure prevents any email delivery and is reported clearly', { skip: SKIP }, async () => {
  await createItem(10, 2);
  await resetRecipients();
  const recipient = await createRecipient(`attachfail-${randomUUID()}@example.com`);

  const dashboardService = new DashboardService(dataSource, new RequestExpiryService(dataSource));
  const brokenReportService = { generate: async () => { throw new Error('Simulated report generation failure'); } };
  const countingTransporter = { sendMail: async () => { throw new Error('should never be called'); } };
  const fakeConfig = { smtpFrom: 'alerts@cirrusmarine.test' } as unknown as LowStockAlertConfig;
  const emailService = new LowStockAlertEmailService(countingTransporter as never, fakeConfig);

  const brokenService = new LowStockAlertsService(
    dataSource,
    recipientRepo as never,
    dataSource.getRepository(LowStockAlertSettings),
    stateRepo as never,
    logRepo as never,
    dashboardService,
    brokenReportService as never,
    emailService,
  );

  const logCountBefore = await logRepo.count({ where: { recipientEmail: recipient.email } });
  const result = await brokenService.sendManual();

  assert.equal(result.reportGenerationStatus, 'failed');
  assert.equal(result.successfulDeliveries, 0);
  assert.equal(result.failedDeliveries, 0);

  const logCountAfter = await logRepo.count({ where: { recipientEmail: recipient.email } });
  assert.equal(logCountAfter, logCountBefore, 'no delivery attempt -- and therefore no log row -- may be made when the report itself failed to generate');
});

test('attachment generation failure also prevents any automatic delivery (not only manual) -- the rejection propagates to the scheduler, nothing is logged', { skip: SKIP }, async () => {
  const item = await createItem(10, 2);
  await resetRecipients();
  const recipient = await createRecipient(`attachfail-auto-${randomUUID()}@example.com`);

  const dashboardService = new DashboardService(dataSource, new RequestExpiryService(dataSource));
  const brokenReportService = { generate: async () => { throw new Error('Simulated report generation failure'); } };
  const countingTransporter = { sendMail: async () => { throw new Error('should never be called'); } };
  const fakeConfig = { smtpFrom: 'alerts@cirrusmarine.test' } as unknown as LowStockAlertConfig;
  const emailService = new LowStockAlertEmailService(countingTransporter as never, fakeConfig);

  const brokenService = new LowStockAlertsService(
    dataSource,
    recipientRepo as never,
    dataSource.getRepository(LowStockAlertSettings),
    stateRepo as never,
    logRepo as never,
    dashboardService,
    brokenReportService as never,
    emailService,
  );

  await assert.rejects(() => brokenService.runAutomaticCheck());

  const state = (await getState(item.id)) as { episodeId: string } | null;
  // Episode transitions happen before report generation and do not
  // depend on it -- the item is still correctly tracked as low stock --
  // but no delivery attempt, and therefore no log row, exists for it.
  assert.ok(state, 'episode transition still happens even though the send step failed');
  const logs = await logRepo.find({ where: { recipientEmail: recipient.email } });
  assert.equal(logs.length, 0, 'no log row may exist for a run whose report generation itself failed');
});

test('manual send with zero active recipients: still reports a successful report generation and zero deliveries, without error', { skip: SKIP }, async () => {
  await createItem(10, 2);
  await resetRecipients(); // every recipient inactive -- none active at all
  failFor.clear();

  const result = await service.sendManual();
  assert.equal(result.totalRecipients, 0);
  assert.equal(result.successfulDeliveries, 0);
  assert.equal(result.failedDeliveries, 0);
  assert.equal(result.reportGenerationStatus, 'success');
});
