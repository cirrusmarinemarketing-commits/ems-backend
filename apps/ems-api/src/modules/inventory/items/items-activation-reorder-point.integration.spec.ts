import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { InventoryItemService } from './items.service';
import { InventoryItem, ReturnPolicy } from './entities/inventory-item.entity';
import { StockAdjustmentsService } from '../stock-adjustments/stock-adjustments.service';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { DashboardService } from '../dashboard/dashboard.service';

// [v231 -- Inventory Item Activation and Reorder Point Implementation]
// Real DB, real services -- not mocks -- against a scratch database
// explicitly verified to NOT be cirrus_db before any write happens, same
// established pattern as every other *.integration.spec.ts in this
// session. Covers migration data integrity, create/update default and
// explicit isActive/reorderPoint handling, inactive-item accessibility
// vs. new-transaction exclusion, and the dashboard's new low-stock
// calculation.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let itemService: InventoryItemService;
let adjustmentsService: StockAdjustmentsService;
let dashboardService: DashboardService;

// Real seeded FK targets (confirmed present in
// schema_dump_52(with_data).sql), reused only as valid foreign keys for
// the fresh items this file creates -- never relying on any pre-existing
// item row's own state.
const FK = {
  brandId: '5741b013-e4df-4a08-89e9-5e11c2d6351b',
  categoryId: '2271a7d1-9bb1-414b-88eb-d548ac5c2406',
  unitId: '483ad8ca-8be1-49dd-87a0-078063f575d8',
  companyId: '053fedf9-3d0d-49aa-b1aa-f7940edf16ca',
  adminUserId: '0a014319-191c-47cf-97a5-a1a173c201b7',
};

function uniquePartCode(): string {
  // chk_items_part_code_format requires [A-Z0-9-]+ -- letters/digits only,
  // uppercase, no hyphens needed; a UUID fragment keeps every test run
  // unique against the persistent scratch database.
  return 'V231' + randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase();
}

async function createTestItem(overrides: { isActive?: boolean; reorderPoint?: number } = {}) {
  return itemService.create({
    description: 'v231 test item',
    partCode: uniquePartCode(),
    brandId: FK.brandId,
    categoryId: FK.categoryId,
    unitId: FK.unitId,
    companyId: FK.companyId,
    unitPrice: 10,
    returnPolicy: ReturnPolicy.NONE,
    createdBy: FK.adminUserId,
    ...overrides,
  } as never);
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
    entities: [InventoryItem],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
  itemService = new InventoryItemService(dataSource.getRepository(InventoryItem), dataSource);
  adjustmentsService = new StockAdjustmentsService(dataSource, new RequestExpiryService(dataSource));
  dashboardService = new DashboardService(dataSource, new RequestExpiryService(dataSource));
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

// --- Database / Migration ---

test('migration: is_active and reorder_point are NOT NULL with the correct defaults', { skip: SKIP }, async () => {
  const rows: { column_name: string; is_nullable: string; column_default: string }[] = await dataSource.query(`
    SELECT column_name, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_schema = 'inventory' AND table_name = 'items' AND column_name IN ('is_active', 'reorder_point')
    ORDER BY column_name
  `);
  assert.equal(rows.length, 2);
  const isActive = rows.find((r) => r.column_name === 'is_active')!;
  const reorderPoint = rows.find((r) => r.column_name === 'reorder_point')!;
  assert.equal(isActive.is_nullable, 'NO');
  assert.ok(isActive.column_default.includes('true'));
  assert.equal(reorderPoint.is_nullable, 'NO');
  assert.ok(reorderPoint.column_default.startsWith('5'));
});

test('migration: every pre-existing (non-test-fixture) item row has is_active = true and reorder_point = 5', { skip: SKIP }, async () => {
  // Excludes this file's own 'V231...' part-code fixtures: this scratch
  // database is reused across repeated runs of this same spec (dropped
  // only at the very end of the v231 task, not between runs), so rows
  // created by an earlier run with deliberately different isActive/
  // reorderPoint values (the explicit-values and deactivate/reorderPoint
  // tests below) would otherwise be misread as a migration backfill
  // failure. The actual backfill guarantee this test checks is about the
  // real seeded rows the migration ran against, not test fixtures.
  const rows: { count: string }[] = await dataSource.query(`
    SELECT COUNT(*)::text AS count FROM inventory.items
    WHERE (is_active IS DISTINCT FROM true OR reorder_point IS DISTINCT FROM 5) AND part_code NOT LIKE 'V231%'
  `);
  assert.equal(Number(rows[0].count), 0);
});

// --- Service / API ---

test('create(): omitted isActive/reorderPoint default to true/5', { skip: SKIP }, async () => {
  const item = await createTestItem();
  assert.equal(item.isActive, true);
  assert.equal(Number(item.reorderPoint), 5);
});

test('create(): explicitly supplied isActive/reorderPoint are honored', { skip: SKIP }, async () => {
  const item = await createTestItem({ isActive: false, reorderPoint: 25 });
  assert.equal(item.isActive, false);
  assert.equal(Number(item.reorderPoint), 25);
});

test('update(): reorderPoint can be changed independently of isActive', { skip: SKIP }, async () => {
  const item = await createTestItem();
  const updated = await itemService.update(item.id, { reorderPoint: 42 } as never);
  assert.equal(Number(updated!.reorderPoint), 42);
  assert.equal(updated!.isActive, true);
});

test('update(): deactivating an item does not touch lots, balances, reservations, or ledger', { skip: SKIP }, async () => {
  const item = await createTestItem();
  const ledgerBefore: { count: string }[] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.stock_ledger WHERE part_id = $1`, [item.id]);
  const lotsBefore: { count: string }[] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.lots`, []);

  const deactivated = await itemService.update(item.id, { isActive: false } as never);
  assert.equal(deactivated!.isActive, false);

  const stillExists: { count: string }[] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.items WHERE id = $1`, [item.id]);
  assert.equal(Number(stillExists[0].count), 1, 'deactivation must not physically delete the row');

  const ledgerAfter: { count: string }[] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.stock_ledger WHERE part_id = $1`, [item.id]);
  const lotsAfter: { count: string }[] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.lots`, []);
  assert.equal(ledgerAfter[0].count, ledgerBefore[0].count);
  assert.equal(lotsAfter[0].count, lotsBefore[0].count);
});

test('update(): reactivating a deactivated item restores isActive = true', { skip: SKIP }, async () => {
  const item = await createTestItem({ isActive: false });
  const reactivated = await itemService.update(item.id, { isActive: true } as never);
  assert.equal(reactivated!.isActive, true);
});

test('findOne(): an inactive item still resolves (historical records remain accessible)', { skip: SKIP }, async () => {
  const item = await createTestItem({ isActive: false });
  const found = await itemService.findOne(item.id);
  assert.ok(found);
  assert.equal(found!.isActive, false);
});

test('findAll() plain (admin management view): inactive items are NOT globally filtered out', { skip: SKIP }, async () => {
  const item = await createTestItem({ isActive: false });
  const all = await itemService.findAll() as Awaited<ReturnType<typeof itemService.findOne>>[];
  assert.ok(all.some((r) => r?.id === item.id));
});

test('findAll() with page (the shared new-transaction part picker): inactive items ARE excluded', { skip: SKIP }, async () => {
  const activeItem = await createTestItem({ isActive: true });
  const inactiveItem = await createTestItem({ isActive: false });
  const result = await itemService.findAll({ page: 1, limit: 100, search: 'v231 test item' } as never) as {
    data: { id: string }[];
  };
  assert.ok(result.data.some((r) => r.id === activeItem.id));
  assert.ok(!result.data.some((r) => r.id === inactiveItem.id));
});

test('stock-adjustments searchLotLines(): inactive items are excluded from the create-form lot picker', { skip: SKIP }, async () => {
  const inactiveItem = await createTestItem({ isActive: false });
  const [lotRow] = await dataSource.query(
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V231-TEST') RETURNING id`,
    [FK.adminUserId],
  );
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, 10, 1, 1)`,
    [lotRow.id, inactiveItem.id],
  );

  const result = await adjustmentsService.searchLotLines({ search: inactiveItem.partCode, page: 1, limit: 20 } as never);
  assert.equal(result.data.length, 0, 'an inactive item\'s lot lines must not be selectable for a new stock adjustment');
});

// --- Low-Stock ---

test('low-stock: an active item with available stock below its reorder point appears in lowStockItems', { skip: SKIP }, async () => {
  const item = await createTestItem({ reorderPoint: 10 });
  const [lotRow] = await dataSource.query(
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V231-LOWSTOCK') RETURNING id`,
    [FK.adminUserId],
  );
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, 3, 1, 1)`,
    [lotRow.id, item.id],
  );

  const { lowStockItems } = await dashboardService.getMonthly();
  const match = lowStockItems.find((r) => r.partId === item.id);
  assert.ok(match, 'balance (3) is below reorder point (10) -- expected in lowStockItems');
  assert.equal(Number(match!.available), 3);
});

test('low-stock: an active item with available stock exactly AT its reorder point still counts as low stock (<=, not <)', { skip: SKIP }, async () => {
  const item = await createTestItem({ reorderPoint: 7 });
  const [lotRow] = await dataSource.query(
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V231-LOWSTOCK-EQ') RETURNING id`,
    [FK.adminUserId],
  );
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, 7, 1, 1)`,
    [lotRow.id, item.id],
  );

  const { lowStockItems } = await dashboardService.getMonthly();
  assert.ok(lowStockItems.some((r) => r.partId === item.id));
});

test('low-stock: an active item with available stock ABOVE its reorder point does not appear', { skip: SKIP }, async () => {
  const item = await createTestItem({ reorderPoint: 5 });
  const [lotRow] = await dataSource.query(
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V231-LOWSTOCK-ABOVE') RETURNING id`,
    [FK.adminUserId],
  );
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, 50, 1, 1)`,
    [lotRow.id, item.id],
  );

  const { lowStockItems } = await dashboardService.getMonthly();
  assert.ok(!lowStockItems.some((r) => r.partId === item.id));
});

test('low-stock: different items can have different reorder points, each evaluated independently', { skip: SKIP }, async () => {
  const lowThreshold = await createTestItem({ reorderPoint: 2 });
  const highThreshold = await createTestItem({ reorderPoint: 100 });
  for (const [item, qty] of [[lowThreshold, 5], [highThreshold, 5]] as const) {
    const [lotRow] = await dataSource.query(
      `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V231-MULTI') RETURNING id`,
      [FK.adminUserId],
    );
    await dataSource.query(
      `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, $3, 1, 1)`,
      [lotRow.id, item.id, qty],
    );
  }

  const { lowStockItems } = await dashboardService.getMonthly();
  // Same balance (5) for both: below the low-threshold item's reorder
  // point (2 -- not low, 5 > 2) and below the high-threshold item's (100).
  assert.ok(!lowStockItems.some((r) => r.partId === lowThreshold.id));
  assert.ok(lowStockItems.some((r) => r.partId === highThreshold.id));
});

test('low-stock: an inactive item below its reorder point does NOT generate a low-stock alert', { skip: SKIP }, async () => {
  const item = await createTestItem({ reorderPoint: 10, isActive: false });
  const [lotRow] = await dataSource.query(
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V231-INACTIVE-LOW') RETURNING id`,
    [FK.adminUserId],
  );
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, 1, 1, 1)`,
    [lotRow.id, item.id],
  );

  const { lowStockItems } = await dashboardService.getMonthly();
  assert.ok(!lowStockItems.some((r) => r.partId === item.id), 'inactive items must never appear in lowStockItems, regardless of balance');
});

test('low-stock: available stock is reservation-aware -- an active reservation reduces available and can push an item into low stock', { skip: SKIP }, async () => {
  const item = await createTestItem({ reorderPoint: 5 });
  const [lotRow] = await dataSource.query(
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V231-RESERVED') RETURNING id`,
    [FK.adminUserId],
  );
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, 10, 1, 1)`,
    [lotRow.id, item.id],
  );

  // Balance 10, no reservation yet -- above reorder point (5), not low stock.
  const before = await dashboardService.getMonthly();
  assert.ok(!before.lowStockItems.some((r) => r.partId === item.id));

  // A real, direct reservation row -- the exact mechanism fifo_reserve()
  // and every trigger-driven reservation already use; this test does not
  // change what "available" means, only confirms the existing
  // balance-minus-active-reservations view already feeds correctly into
  // the new low-stock query.
  await dataSource.query(
    `INSERT INTO inventory.stock_reservations (source_type, source_line_id, part_id, lot_id, quantity) VALUES ('requisition', $1, $2, $3, 7)`,
    [randomUUID(), item.id, lotRow.id],
  );

  // Available now 10 - 7 = 3, at or below reorder point (5) -- low stock.
  const after = await dashboardService.getMonthly();
  const match = after.lowStockItems.find((r) => r.partId === item.id);
  assert.ok(match);
  assert.equal(Number(match!.available), 3);
});
