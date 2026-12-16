import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DataSource } from 'typeorm';
import { StockAdjustmentsService } from './stock-adjustments.service';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { StockAdjustment, AdjustmentDirection } from './entities/stock-adjustment.entity';
import { StockAdjustmentLine } from './entities/stock-adjustment-line.entity';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { Lot } from '../item-lots/entities/lot.entity';

// [Implement stock increase support in the existing Inventory Stock
// Adjustments feature, claude_prompt.txt] Real DB, real service
// (StockAdjustmentsService), real database triggers -- not mocks --
// against a scratch database explicitly verified to NOT be cirrus_db
// before any write happens, mirroring this module's own
// stock-adjustments.sa1-remediation.integration.spec.ts pattern exactly
// (same FIXTURE user ids, same dedicated-lot-per-file setup, same
// "re-read current balance, assert the delta" style). This file is
// migration 1796205000000-StockAdjustmentDirection's own real-trigger
// coverage -- the one thing a mocked unit test cannot prove (whether
// `stock_adjustment_lines_reserve()` actually skips reserving for
// 'increase', and whether `stock_adjustments_on_status_change()` actually
// posts the right sign/ledger row for each direction).
//
// IMPORTANT: this migration has NOT been run against any database as
// part of this task (per the task's own explicit instruction). Every
// test below is `{ skip: SKIP }`-gated exactly like the SA-1 file, AND
// will additionally fail with a clear Postgres error (undefined column
// "direction" / undefined type) on any scratch database that has not yet
// had 1796205000000-StockAdjustmentDirection's up() applied -- this is
// expected and does not indicate a code defect; it is the proof this
// migration still needs to be run before these specific behaviors exist
// in any real database, exactly as documented in the final report's
// "deployment steps required" section.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let service: StockAdjustmentsService;

const FIXTURE = {
  partId: '544f6731-17d0-478d-b1a6-4b7b9cbea227',
  lotId: '',
  adminUserId: '81c34f06-18d1-45cc-9216-2a5f94e50fab',
  reviewerUserId: '6326f502-6452-476e-9e20-2734df8360a0',
};

async function lotBalance(): Promise<number> {
  const rows: { balance: string }[] = await dataSource.query(
    `SELECT balance::text AS balance FROM inventory.part_lot_balances WHERE lot_id = $1 AND part_id = $2`,
    [FIXTURE.lotId, FIXTURE.partId],
  );
  return rows.length ? Number(rows[0].balance) : 0;
}

async function activeReservationCount(adjustmentId: string): Promise<number> {
  const rows: unknown[] = await dataSource.query(
    `SELECT sr.id FROM inventory.stock_reservations sr
     JOIN inventory.stock_adjustment_lines sal ON sal.id = sr.source_line_id
     WHERE sal.adjustment_id = $1 AND sr.status = 'active'`,
    [adjustmentId],
  );
  return rows.length;
}

async function anyReservationRows(adjustmentId: string): Promise<number> {
  const rows: unknown[] = await dataSource.query(
    `SELECT sr.id FROM inventory.stock_reservations sr
     JOIN inventory.stock_adjustment_lines sal ON sal.id = sr.source_line_id
     WHERE sal.adjustment_id = $1`,
    [adjustmentId],
  );
  return rows.length;
}

async function ledgerRowsFor(adjustmentId: string): Promise<{ movement_type: string; quantity: string }[]> {
  return dataSource.query(
    `SELECT movement_type, quantity::text AS quantity FROM inventory.stock_ledger
     WHERE source_document_type = 'adjustment' AND source_document_id = $1`,
    [adjustmentId],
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
    entities: [StockAdjustment, StockAdjustmentLine, InventoryItem, Lot],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
  service = new StockAdjustmentsService(dataSource, new RequestExpiryService(dataSource));

  // Dedicated, isolated lot for this file's own use -- same reasoning as
  // the SA-1 integration spec's own `before()`: a fresh UUID every run so
  // repeated runs never share or exhaust balance with each other or with
  // the real seeded lot.
  const [lotRow] = await dataSource.query(
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'DIRECTION-REGRESSION-TEST') RETURNING id`,
    [FIXTURE.adminUserId],
  );
  FIXTURE.lotId = lotRow.id;
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, 100000, 1, 1)`,
    [FIXTURE.lotId, FIXTURE.partId],
  );
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

// Testing requirement: "Reservation behavior for each type" + requirement
// 5 ("does not require reserving existing stock"). Proven two ways: zero
// reservation rows exist at all (not merely zero ACTIVE ones), and the
// requested quantity deliberately exceeds the lot's entire balance --
// which would fail the (skipped) availability check for a decrease.
test('direction: creating an INCREASE adjustment creates NO stock_reservations row, even for a quantity exceeding the lot\'s balance', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    {
      reason: 'direction regression: increase create, no reservation',
      direction: AdjustmentDirection.INCREASE,
      lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: before + 50_000 }],
    } as never,
    FIXTURE.adminUserId,
  );
  assert.equal(await anyReservationRows(adjustment.id), 0);
  // Stock is unaffected until approval (requirement 4) -- create alone
  // never credits anything.
  assert.equal(await lotBalance(), before);
});

// Regression: a DECREASE adjustment's reservation behavior from before
// this round is completely unchanged -- one active reservation at create
// time, same as SA-1's own tests already cover.
test('direction: creating a DECREASE adjustment still creates exactly one active stock_reservations row (unchanged regression)', { skip: SKIP }, async () => {
  const { adjustment } = await service.createAdjustment(
    {
      reason: 'direction regression: decrease create, reservation unchanged',
      direction: AdjustmentDirection.DECREASE,
      lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 3 }],
    } as never,
    FIXTURE.adminUserId,
  );
  assert.equal(await activeReservationCount(adjustment.id), 1);
  await service.rejectAdjustment(adjustment.id, FIXTURE.adminUserId); // release the hold, tidy up
});

// Testing requirement: "Approval of both adjustment types" + "Correct
// positive ... stock ledger entries" + requirement 4 ("credited only
// after approval").
test('direction: approving an INCREASE adjustment credits stock by exactly the requested quantity and posts one positive ledger row', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    {
      reason: 'direction regression: increase approve',
      direction: AdjustmentDirection.INCREASE,
      lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 7 }],
    } as never,
    FIXTURE.adminUserId,
  );
  // Confirms requirement 4 directly: still pending, stock not yet moved.
  assert.equal(await lotBalance(), before);

  await service.approveAdjustment(adjustment.id, FIXTURE.reviewerUserId);

  const after = await lotBalance();
  assert.equal(after, before + 7);

  const ledgerRows = await ledgerRowsFor(adjustment.id);
  assert.equal(ledgerRows.length, 1);
  assert.equal(ledgerRows[0].movement_type, 'adjustment');
  assert.equal(Number(ledgerRows[0].quantity), 7);
});

// Testing requirement: "Correct ... negative stock ledger entries" +
// regression for the pre-existing decrease approval path, now routed
// through the direction-aware trigger instead of the single-branch one.
test('direction: approving a DECREASE adjustment still debits stock and posts one negative ledger row (unchanged regression)', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    {
      reason: 'direction regression: decrease approve',
      direction: AdjustmentDirection.DECREASE,
      lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 5 }],
    } as never,
    FIXTURE.adminUserId,
  );
  await service.approveAdjustment(adjustment.id, FIXTURE.reviewerUserId);

  const after = await lotBalance();
  assert.equal(after, before - 5);

  const ledgerRows = await ledgerRowsFor(adjustment.id);
  assert.equal(ledgerRows.length, 1);
  assert.equal(ledgerRows[0].movement_type, 'adjustment');
  assert.equal(Number(ledgerRows[0].quantity), -5);
});

// Testing requirement: "Rejection of both adjustment types" + requirement
// 4 ("pending or rejected adjustments must not increase stock").
test('direction: rejecting an INCREASE adjustment leaves stock unchanged and posts no ledger row', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    {
      reason: 'direction regression: increase reject',
      direction: AdjustmentDirection.INCREASE,
      lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 9 }],
    } as never,
    FIXTURE.adminUserId,
  );
  await service.rejectAdjustment(adjustment.id, FIXTURE.reviewerUserId);

  const after = await lotBalance();
  assert.equal(after, before);
  assert.equal((await ledgerRowsFor(adjustment.id)).length, 0);
  // No reservation ever existed to release -- confirms the release UPDATE
  // in the trigger's rejected/expired branch is a harmless no-op for an
  // increase, not a silent error.
  assert.equal(await anyReservationRows(adjustment.id), 0);
});

// Regression: rejecting a DECREASE adjustment is unchanged (SA-1 #6's own
// scenario, re-proven against the direction-aware trigger).
test('direction: rejecting a DECREASE adjustment still releases its reservation and leaves stock unchanged (unchanged regression)', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    {
      reason: 'direction regression: decrease reject',
      direction: AdjustmentDirection.DECREASE,
      lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 6 }],
    } as never,
    FIXTURE.adminUserId,
  );
  await service.rejectAdjustment(adjustment.id, FIXTURE.reviewerUserId);

  const after = await lotBalance();
  assert.equal(after, before);
  assert.equal((await ledgerRowsFor(adjustment.id)).length, 0);

  const reservationRows: { status: string }[] = await dataSource.query(
    `SELECT sr.status FROM inventory.stock_reservations sr
     JOIN inventory.stock_adjustment_lines sal ON sal.id = sr.source_line_id
     WHERE sal.adjustment_id = $1`,
    [adjustment.id],
  );
  assert.equal(reservationRows.length, 1);
  assert.equal(reservationRows[0].status, 'released');
});

// Testing requirement: "Existing stock reduction regression behavior" --
// maker-checker (self-approval guard) and permission-gated approval are
// unaffected by direction; proven for INCREASE specifically since SA-1's
// own file already proves it for decrease.
test('direction: self-approval is still forbidden for an INCREASE adjustment, and mutates nothing', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    {
      reason: 'direction regression: increase self-approval forbidden',
      direction: AdjustmentDirection.INCREASE,
      lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 1 }],
    } as never,
    FIXTURE.adminUserId,
  );

  await assert.rejects(
    () => service.approveAdjustment(adjustment.id, FIXTURE.adminUserId),
    (error: unknown) => {
      const response = (error as { getResponse?: () => unknown }).getResponse?.();
      assert.equal((response as { errorCode?: string })?.errorCode, 'STOCK_ADJUSTMENT_SELF_APPROVAL_FORBIDDEN');
      return true;
    },
  );

  assert.equal(await lotBalance(), before);
  assert.equal((await ledgerRowsFor(adjustment.id)).length, 0);

  // Confirms the rejection above was specifically about self-approval --
  // a different, real reviewer can still approve the same adjustment.
  await service.approveAdjustment(adjustment.id, FIXTURE.reviewerUserId);
  assert.equal(await lotBalance(), before + 1);
});

// Testing requirement: "Return sufficient adjustment direction/type
// information in the existing API responses." findOne() returns the full
// entity row (see stock-adjustments.service.ts), so `direction` surfaces
// automatically -- this proves it against the real database, not just
// the entity mapping.
test('direction: findOne() surfaces the stored direction for both an increase and a decrease adjustment', { skip: SKIP }, async () => {
  const { adjustment: increaseAdj } = await service.createAdjustment(
    { reason: 'direction regression: findOne increase', direction: AdjustmentDirection.INCREASE, lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 1 }] } as never,
    FIXTURE.adminUserId,
  );
  const { adjustment: decreaseAdj } = await service.createAdjustment(
    { reason: 'direction regression: findOne decrease', lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 1 }] } as never,
    FIXTURE.adminUserId,
  );

  const increaseFound = await service.findOne(increaseAdj.id);
  const decreaseFound = await service.findOne(decreaseAdj.id);
  assert.equal(increaseFound.direction, AdjustmentDirection.INCREASE);
  assert.equal(decreaseFound.direction, AdjustmentDirection.DECREASE);

  await service.rejectAdjustment(increaseAdj.id, FIXTURE.reviewerUserId);
  await service.rejectAdjustment(decreaseAdj.id, FIXTURE.reviewerUserId);
});
