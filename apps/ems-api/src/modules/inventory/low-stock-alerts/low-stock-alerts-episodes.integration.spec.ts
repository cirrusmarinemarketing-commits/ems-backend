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

// claude_prompt.txt ("v235", "§9 Testing Requirements", "Low-stock
// detection" + "Episode tracking"): real services against a disposable
// scratch database. A hand-written fake transporter stands in for SMTP
// (the one legitimate external-service boundary); everything else --
// DB, DashboardService's real low-stock query, real PDF/CSV generation
// -- is the genuine class, not a mock.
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

function uniquePartCode(): string {
  return 'V235E' + randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase();
}

async function createItem(reorderPoint: number, availableQty: number) {
  const item = await itemService.create({
    description: 'v235 episode test item',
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
  const [lotRow] = await dataSource.query(`INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V235-EPISODE') RETURNING id`, [
    FK.adminUserId,
  ]);
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, $3, 1, 1)`,
    [lotRow.id, item.id, availableQty],
  );
  return item;
}

async function addStock(itemId: string, qty: number) {
  const [lotRow] = await dataSource.query(`INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V235-EPISODE-TOPUP') RETURNING id`, [
    FK.adminUserId,
  ]);
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, $3, 1, 1)`,
    [lotRow.id, itemId, qty],
  );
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

async function countSentLogs(itemId: string, episodeId: string, email: string) {
  return logRepo.count({ where: { itemId, episodeId, recipientEmail: email, alertType: 'automatic', deliveryStatus: 'sent' } });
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
  const fakeTransporter = { sendMail: async () => ({ messageId: 'ok' }) };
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

// --- Low-stock detection (delegation to DashboardService) ------------------

test('getCurrentLowStockItems(): an active item below its reorder point is included', { skip: SKIP }, async () => {
  const item = await createItem(10, 3);
  const items = await service.getCurrentLowStockItems();
  assert.ok(items.some((i) => i.partId === item.id));
});

test('getCurrentLowStockItems(): an active item above its reorder point is excluded', { skip: SKIP }, async () => {
  const item = await createItem(5, 50);
  const items = await service.getCurrentLowStockItems();
  assert.ok(!items.some((i) => i.partId === item.id));
});

test('getCurrentLowStockItems(): an inactive item is excluded even when below its reorder point', { skip: SKIP }, async () => {
  const item = await itemService.create({
    description: 'v235 inactive test item',
    partCode: uniquePartCode(),
    brandId: FK.brandId,
    categoryId: FK.categoryId,
    unitId: FK.unitId,
    companyId: FK.companyId,
    unitPrice: 10,
    returnPolicy: ReturnPolicy.NONE,
    createdBy: FK.adminUserId,
    reorderPoint: 10,
    isActive: false,
  } as never);
  const [lotRow] = await dataSource.query(`INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V235-INACTIVE') RETURNING id`, [
    FK.adminUserId,
  ]);
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, 1, 1, 1)`,
    [lotRow.id, item.id],
  );
  const items = await service.getCurrentLowStockItems();
  assert.ok(!items.some((i) => i.partId === item.id));
});

test('getCurrentLowStockItems(): available exactly equal to reorder point is included (<=, not <)', { skip: SKIP }, async () => {
  const item = await createItem(7, 7);
  const items = await service.getCurrentLowStockItems();
  assert.ok(items.some((i) => i.partId === item.id));
});

test('getCurrentLowStockItems(): an active reservation reduces available stock and can trigger inclusion', { skip: SKIP }, async () => {
  const item = await createItem(5, 10);
  const before = await service.getCurrentLowStockItems();
  assert.ok(!before.some((i) => i.partId === item.id));

  const [lotRow] = await dataSource.query(`SELECT id FROM inventory.lots WHERE po_number = 'V235-EPISODE' ORDER BY created_at DESC LIMIT 1`);
  await dataSource.query(
    `INSERT INTO inventory.stock_reservations (source_type, source_line_id, part_id, lot_id, quantity) VALUES ('requisition', $1, $2, $3, 7)`,
    [randomUUID(), item.id, lotRow.id],
  );

  const after = await service.getCurrentLowStockItems();
  assert.ok(after.some((i) => i.partId === item.id));
});

// --- Episode tracking -------------------------------------------------------

test('episode: first low-stock transition creates an episode, and a pending active recipient gets a successful log', { skip: SKIP }, async () => {
  const item = await createItem(10, 2);
  await resetRecipients();
  const recipient = await createRecipient(`r1-${randomUUID()}@example.com`);

  const result = await service.runAutomaticCheck();
  assert.ok(result.itemCount > 0);

  const state = await getState(item.id);
  assert.ok(state, 'a state row must exist after the first transition');
  assert.equal((state as { isLowStock: boolean }).isLowStock, true);
  assert.ok((state as { episodeId: string | null }).episodeId);

  const episodeId = (state as { episodeId: string }).episodeId;
  const sentCount = await countSentLogs(item.id, episodeId, recipient.email);
  assert.equal(sentCount, 1, 'exactly one successful automatic log for this item/episode/recipient');
});

test('episode: repeated scheduler runs do not duplicate successful deliveries to the same recipient', { skip: SKIP }, async () => {
  const item = await createItem(10, 2);
  await resetRecipients();
  const recipient = await createRecipient(`r2-${randomUUID()}@example.com`);

  await service.runAutomaticCheck();
  const stateAfterFirst = (await getState(item.id)) as { episodeId: string };
  const countAfterFirst = await countSentLogs(item.id, stateAfterFirst.episodeId, recipient.email);
  assert.equal(countAfterFirst, 1);

  // Second run: item is still low stock, same episode, recipient already
  // successfully notified -- must NOT send (and must NOT log) again.
  await service.runAutomaticCheck();
  const countAfterSecond = await countSentLogs(item.id, stateAfterFirst.episodeId, recipient.email);
  assert.equal(countAfterSecond, 1, 'no duplicate successful log after a second run with nothing new pending');
});

test('episode: recovery (available stock rises above reorder point) closes the episode', { skip: SKIP }, async () => {
  const item = await createItem(5, 2);
  await resetRecipients();
  await createRecipient(`r3-${randomUUID()}@example.com`);

  await service.runAutomaticCheck();
  const openState = (await getState(item.id)) as { isLowStock: boolean; episodeId: string; recoveredAt: Date | null };
  assert.equal(openState.isLowStock, true);
  assert.equal(openState.recoveredAt, null);

  await addStock(item.id, 1000); // now far above reorder point
  await service.runAutomaticCheck();

  const recoveredState = (await getState(item.id)) as { isLowStock: boolean; recoveredAt: Date | null; episodeId: string };
  assert.equal(recoveredState.isLowStock, false);
  assert.ok(recoveredState.recoveredAt, 'recoveredAt must be set once the item is no longer low stock');
  assert.equal(recoveredState.episodeId, openState.episodeId, 'episode id is kept for historical log correlation, not cleared');
});

test('episode: a new low-stock transition after recovery creates a NEW episode and allows a new automatic notification', { skip: SKIP }, async () => {
  const item = await createItem(5, 2);
  await resetRecipients();
  const recipient = await createRecipient(`r4-${randomUUID()}@example.com`);

  await service.runAutomaticCheck();
  const firstEpisode = ((await getState(item.id)) as { episodeId: string }).episodeId;
  const firstEpisodeSentCount = await countSentLogs(item.id, firstEpisode, recipient.email);
  assert.equal(firstEpisodeSentCount, 1);

  await addStock(item.id, 1000);
  await service.runAutomaticCheck(); // recovers

  // Drop a fresh lot with a negative-ish effect isn't possible (lots only
  // add stock) -- simulate re-entering low stock via a reservation against
  // the now-large balance instead, same mechanism the detection tests
  // above already use, confirmed by this codebase's own established
  // reservation-driven low-stock test pattern.
  const [lotRow] = await dataSource.query(`SELECT id FROM inventory.lots WHERE po_number = 'V235-EPISODE' ORDER BY created_at DESC LIMIT 1`);
  await dataSource.query(
    `INSERT INTO inventory.stock_reservations (source_type, source_line_id, part_id, lot_id, quantity) VALUES ('requisition', $1, $2, $3, 998)`,
    [randomUUID(), item.id, lotRow.id],
  );

  await service.runAutomaticCheck();
  const secondState = (await getState(item.id)) as { episodeId: string; isLowStock: boolean };
  assert.equal(secondState.isLowStock, true);
  assert.notEqual(secondState.episodeId, firstEpisode, 'a new episode id must be assigned for the new low-stock entry');

  const secondEpisodeSentCount = await countSentLogs(item.id, secondState.episodeId, recipient.email);
  assert.equal(secondEpisodeSentCount, 1, 'the new episode allows a fresh automatic notification to the same recipient');
});
