import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DataSource } from 'typeorm';
import { StockAdjustmentsService } from './stock-adjustments.service';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { StockAdjustment } from './entities/stock-adjustment.entity';
import { StockAdjustmentLine } from './entities/stock-adjustment-line.entity';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { Lot } from '../item-lots/entities/lot.entity';
import { PermissionsService } from '../../auth/permissions.service';

// [v227 -- Stock Adjustment Critical Defect Remediation, SA-1] Real DB,
// real service (StockAdjustmentsService), real database trigger -- not
// mocks -- against a scratch database explicitly verified to NOT be
// cirrus_db before any write happens, mirroring this codebase's
// established authorization-remediation-v224.integration.spec.ts
// pattern. This file exercises the actual Postgres trigger that SA-1's
// fix (migration 1796181000000-FixStockAdjustmentLinesReserveTrigger)
// corrects -- the one piece of this defect that cannot be verified by a
// mocked unit test, per this task's own explicit "do not claim
// trigger-level verification based only on mocked unit tests."
//
// Every test re-reads the lot's CURRENT balance before acting and
// asserts the DELTA, not an absolute value -- this scratch database is
// persistent across repeated runs of this same file (no per-test
// cleanup/reset). A dedicated, freshly-created lot (see `before()`) with
// a large starting balance is used instead of reusing the shared,
// finite real seeded lot -- the real lot's balance is also consumed by
// the self-approval of its own creator across repeated runs and would
// eventually be exhausted by this file's own repeated runs alone
// (confirmed empirically: a second run against the shared real lot
// failed with "available 0.000" once prior runs' approved adjustments
// and one deliberately-never-released reservation from the #8a test
// had consumed/reserved all of it).
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let service: StockAdjustmentsService;

// partId is a real seeded row (confirmed present in
// schema_dump_52(with_data).sql's own COPY data block) -- only used as a
// valid FK target for the dedicated lot created below, never for its own
// pre-existing lot/balance. adminUserId/accountantUserId are likewise
// real and seeded (both independently confirmed, via v229's own
// migration testing, to hold stock_adjustments.approve).
//
// [v229 update] approveAdjustment() now rejects self-approval -- every
// test below that approves (rather than rejects) an adjustment must use
// a DIFFERENT reviewer id from whichever id created it. reviewerUserId
// is used for every such approval; adminUserId remains the creator
// throughout, unchanged from v227.
const FIXTURE = {
  partId: '544f6731-17d0-478d-b1a6-4b7b9cbea227',
  lotId: '',
  adminUserId: '81c34f06-18d1-45cc-9216-2a5f94e50fab',
  reviewerUserId: '6326f502-6452-476e-9e20-2734df8360a0',
  // Real seeded Technician -- confirmed (via v229's own migration) to
  // hold stock_adjustments.read/.create but NOT .approve.
  technicianUserId: '80882333-58a6-492c-8b04-e26d4e8ad3be',
  // Real seeded HR Officer -- confirmed to hold none of the three
  // stock_adjustments codes at all (same account already used throughout
  // this session's prior rounds as the "holds almost nothing relevant"
  // negative-permission fixture).
  noPermissionUserId: '43f37f8f-8393-4b26-88ec-f6b219b31b03',
};

let permissionsService: PermissionsService;

async function lotBalance(): Promise<number> {
  const rows: { balance: string }[] = await dataSource.query(
    `SELECT balance::text AS balance FROM inventory.part_lot_balances WHERE lot_id = $1 AND part_id = $2`,
    [FIXTURE.lotId, FIXTURE.partId],
  );
  return rows.length ? Number(rows[0].balance) : 0;
}

async function itemTotalAvailable(): Promise<number> {
  const rows: { available: string }[] = await dataSource.query(
    `SELECT available::text AS available FROM inventory.part_balances_available WHERE part_id = $1`,
    [FIXTURE.partId],
  );
  return rows.length ? Number(rows[0].available) : 0;
}

async function sumOfLotBalances(): Promise<number> {
  const rows: { total: string }[] = await dataSource.query(
    `SELECT COALESCE(SUM(balance), 0)::text AS total FROM inventory.part_lot_balances WHERE part_id = $1`,
    [FIXTURE.partId],
  );
  return Number(rows[0].total);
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
  permissionsService = new PermissionsService(dataSource);

  // Dedicated, isolated lot for this test file's own use -- a fresh
  // UUID every run, so repeated runs never share or exhaust balance
  // with each other or with the real seeded lot. The lot_line insert
  // fires the real trg_lot_lines_post_ledger trigger, posting a real
  // 'receipt' ledger row, so this lot's balance is established through
  // the same mechanism every other lot's balance is -- not faked.
  const [lotRow] = await dataSource.query(
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'SA1-REGRESSION-TEST') RETURNING id`,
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

// Phase 3, item 2 (and the only direction the current DTO/business rule
// actually supports -- see the final report's explicit note on item 1,
// "positive adjustment increases stock": CreateStockAdjustmentLineDto's
// own `@Min(0.001)` plus its documented "a quantity to remove" contract
// means every real adjustment line reduces stock; there is no
// representable "increase" operation in the current design, and this
// task's own constraints forbid silently introducing new stock-adjustment
// business rules to manufacture one).
test('SA-1 #2: an approved adjustment decreases stock by exactly the requested quantity', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    { reason: 'SA-1 regression: decrease', lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 3 }] } as never,
    FIXTURE.adminUserId,
  );
  await service.approveAdjustment(adjustment.id, FIXTURE.reviewerUserId);
  const after = await lotBalance();
  assert.equal(after, before - 3);
});

// Phase 3, item 3 + item 4.
test('SA-1 #3/#4: approval creates exactly one ledger movement, with the correct sign and quantity', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    { reason: 'SA-1 regression: ledger shape', lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 2 }] } as never,
    FIXTURE.adminUserId,
  );
  await service.approveAdjustment(adjustment.id, FIXTURE.reviewerUserId);

  const ledgerRows: { movement_type: string; quantity: string }[] = await dataSource.query(
    `SELECT movement_type, quantity::text AS quantity FROM inventory.stock_ledger WHERE source_document_type = 'adjustment' AND source_document_id = $1`,
    [adjustment.id],
  );
  assert.equal(ledgerRows.length, 1);
  assert.equal(ledgerRows[0].movement_type, 'adjustment');
  assert.equal(Number(ledgerRows[0].quantity), -2);

  const after = await lotBalance();
  assert.equal(after, before - 2);
});

// Phase 3, item 5. The application-level guard (approveAdjustment's own
// `if (adjustment.status !== PENDING) throw BadRequestException`) was
// already correct before this round's fix -- this test regression-locks
// it, since SA-1's own fix touches triggers on the same table and this
// guard is the first line of defense against a double stock effect.
test('SA-1 #5: approving an already-approved adjustment is rejected and does not move stock twice', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    { reason: 'SA-1 regression: double approval', lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 1 }] } as never,
    FIXTURE.adminUserId,
  );
  await service.approveAdjustment(adjustment.id, FIXTURE.reviewerUserId);
  await assert.rejects(() => service.approveAdjustment(adjustment.id, FIXTURE.reviewerUserId));

  const ledgerRows: unknown[] = await dataSource.query(
    `SELECT id FROM inventory.stock_ledger WHERE source_document_type = 'adjustment' AND source_document_id = $1`,
    [adjustment.id],
  );
  assert.equal(ledgerRows.length, 1);
  const after = await lotBalance();
  assert.equal(after, before - 1);
});

// Phase 3, item 6.
test('SA-1 #6: a rejected adjustment does not change stock', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    { reason: 'SA-1 regression: reject', lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 4 }] } as never,
    FIXTURE.adminUserId,
  );
  await service.rejectAdjustment(adjustment.id, FIXTURE.adminUserId);

  const ledgerRows: unknown[] = await dataSource.query(
    `SELECT id FROM inventory.stock_ledger WHERE source_document_type = 'adjustment' AND source_document_id = $1`,
    [adjustment.id],
  );
  assert.equal(ledgerRows.length, 0);

  const reservationRows: { status: string }[] = await dataSource.query(
    `SELECT sr.status FROM inventory.stock_reservations sr
     JOIN inventory.stock_adjustment_lines sal ON sal.id = sr.source_line_id
     WHERE sal.adjustment_id = $1`,
    [adjustment.id],
  );
  assert.equal(reservationRows.length, 1);
  assert.equal(reservationRows[0].status, 'released');

  const after = await lotBalance();
  assert.equal(after, before);
});

// Phase 3, item 7. createAdjustment() wraps header+line inserts in
// dataSource.transaction() -- confirmed by reading the service, not
// assumed -- so the line insert's trigger exception rolls back the
// already-inserted header too.
test('SA-1 #7: requesting more than the available lot balance fails safely and leaves no partial record', { skip: SKIP }, async () => {
  const before = await lotBalance();
  await assert.rejects(() =>
    service.createAdjustment(
      { reason: 'SA-1 regression: insufficient stock', lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: before + 1000 }] } as never,
      FIXTURE.adminUserId,
    ),
  );
  const after = await lotBalance();
  assert.equal(after, before);

  const orphanHeaders: unknown[] = await dataSource.query(
    `SELECT id FROM inventory.stock_adjustments WHERE reason = 'SA-1 regression: insufficient stock'`,
  );
  assert.equal(orphanHeaders.length, 0);
});

// Phase 3, item 8. Note on how this is actually exercised: approveAdjustment()
// calls expireStaleRequests() FIRST, which sweeps any stale 'pending' row to
// 'expired' before the approve attempt itself runs -- so going through the
// service, a forced-into-the-past expires_at never actually reaches the
// trigger's own `IF now() > OLD.expires_at THEN RAISE EXCEPTION` branch; it's
// caught earlier by the existing, separately-correct expiry-on-read guard
// (see the next test). To exercise the trigger's OWN rollback behavior --
// what Phase 2 actually asks for, "if any stock update or ledger operation
// fails, the entire approval transaction must roll back" -- this test issues
// the UPDATE directly (bypassing the service's extra guard on purpose, the
// same way a concurrent/racing request or a future code path without that
// guard would) and confirms Postgres rolls back the WHOLE statement,
// including the status flip itself, not just the ledger insert.
test('SA-1 #8a: the database trigger rolls back the entire UPDATE (status included) when it raises mid-transaction', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    { reason: 'SA-1 regression: trigger-level rollback', lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 1 }] } as never,
    FIXTURE.adminUserId,
  );
  await dataSource.query(`UPDATE inventory.stock_adjustments SET expires_at = now() - interval '1 hour' WHERE id = $1`, [adjustment.id]);

  await assert.rejects(() =>
    dataSource.query(`UPDATE inventory.stock_adjustments SET status = 'approved', reviewed_by = $2 WHERE id = $1`, [adjustment.id, FIXTURE.adminUserId]),
  );

  const statusRows: { status: string }[] = await dataSource.query(
    `SELECT status FROM inventory.stock_adjustments WHERE id = $1`,
    [adjustment.id],
  );
  assert.equal(statusRows[0].status, 'pending');

  const ledgerRows: unknown[] = await dataSource.query(
    `SELECT id FROM inventory.stock_ledger WHERE source_document_type = 'adjustment' AND source_document_id = $1`,
    [adjustment.id],
  );
  assert.equal(ledgerRows.length, 0);

  const reservationRows: { status: string }[] = await dataSource.query(
    `SELECT sr.status FROM inventory.stock_reservations sr
     JOIN inventory.stock_adjustment_lines sal ON sal.id = sr.source_line_id
     WHERE sal.adjustment_id = $1`,
    [adjustment.id],
  );
  assert.equal(reservationRows[0].status, 'active');

  const after = await lotBalance();
  assert.equal(after, before);
});

// Companion to #8a, through the real service: a stale pending adjustment
// is swept to 'expired' (releasing its reservation, same as a reject) by
// the existing RequestExpiryService.expireStaleRequests() call every read/
// approve/reject entry point already makes, and approveAdjustment() then
// cleanly rejects the attempt because the row is no longer 'pending' --
// stock is never moved, confirming the application-level guard and the
// pre-existing expiry mechanism combine correctly, not just the trigger.
test('SA-1 #8b: approving a stale pending adjustment through the service sweeps it to expired and rejects cleanly, never moving stock', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    { reason: 'SA-1 regression: service-level expiry sweep', lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 1 }] } as never,
    FIXTURE.adminUserId,
  );
  await dataSource.query(`UPDATE inventory.stock_adjustments SET expires_at = now() - interval '1 hour' WHERE id = $1`, [adjustment.id]);

  await assert.rejects(() => service.approveAdjustment(adjustment.id, FIXTURE.adminUserId));

  const statusRows: { status: string }[] = await dataSource.query(
    `SELECT status FROM inventory.stock_adjustments WHERE id = $1`,
    [adjustment.id],
  );
  assert.equal(statusRows[0].status, 'expired');

  const ledgerRows: unknown[] = await dataSource.query(
    `SELECT id FROM inventory.stock_ledger WHERE source_document_type = 'adjustment' AND source_document_id = $1`,
    [adjustment.id],
  );
  assert.equal(ledgerRows.length, 0);

  const after = await lotBalance();
  assert.equal(after, before);
});

// Phase 3, item 9.
test('SA-1 #9: lot-level balances stay consistent with the item-level total after an approved adjustment', { skip: SKIP }, async () => {
  const lotBefore = await lotBalance();
  const sumBefore = await sumOfLotBalances();
  const availableBefore = await itemTotalAvailable();
  assert.equal(sumBefore, availableBefore + (await (async () => {
    const rows: { reserved: string }[] = await dataSource.query(
      `SELECT COALESCE(SUM(quantity), 0)::text AS reserved FROM inventory.stock_reservations WHERE part_id = $1 AND status = 'active'`,
      [FIXTURE.partId],
    );
    return Number(rows[0].reserved);
  })()));

  const { adjustment } = await service.createAdjustment(
    { reason: 'SA-1 regression: lot/total consistency', lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 2 }] } as never,
    FIXTURE.adminUserId,
  );
  await service.approveAdjustment(adjustment.id, FIXTURE.reviewerUserId);

  const lotAfter = await lotBalance();
  const sumAfter = await sumOfLotBalances();
  assert.equal(lotAfter, lotBefore - 2);
  assert.equal(sumAfter, sumBefore - 2);
});

// [v229 -- Complete Stock Adjustment Authorization and Lifecycle
// Security Remediation] Section 4 (Self-Approval Protection) and Section
// 6's "Creator cannot approve their own adjustment" / "Failed
// authorization or self-approval does not consume reservations or
// modify stock" test requirements, exercised against the real service
// and real database -- not a mock -- so the "before any mutation" claim
// is actually verified (reservation still active, no ledger row, no
// balance change), not merely asserted from reading the code.
test('v229: a creator cannot approve their own adjustment, and the attempt mutates nothing', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    { reason: 'v229 regression: self-approval', lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 1 }] } as never,
    FIXTURE.adminUserId,
  );

  await assert.rejects(
    () => service.approveAdjustment(adjustment.id, FIXTURE.adminUserId),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      const response = (error as { getResponse?: () => unknown }).getResponse?.();
      assert.equal((response as { errorCode?: string })?.errorCode, 'STOCK_ADJUSTMENT_SELF_APPROVAL_FORBIDDEN');
      return true;
    },
  );

  const statusRows: { status: string }[] = await dataSource.query(
    `SELECT status FROM inventory.stock_adjustments WHERE id = $1`,
    [adjustment.id],
  );
  assert.equal(statusRows[0].status, 'pending');

  const ledgerRows: unknown[] = await dataSource.query(
    `SELECT id FROM inventory.stock_ledger WHERE source_document_type = 'adjustment' AND source_document_id = $1`,
    [adjustment.id],
  );
  assert.equal(ledgerRows.length, 0);

  const reservationRows: { status: string }[] = await dataSource.query(
    `SELECT sr.status FROM inventory.stock_reservations sr
     JOIN inventory.stock_adjustment_lines sal ON sal.id = sr.source_line_id
     WHERE sal.adjustment_id = $1`,
    [adjustment.id],
  );
  assert.equal(reservationRows[0].status, 'active');

  const after = await lotBalance();
  assert.equal(after, before);

  // Confirms the creator CAN still approve once a different, real
  // reviewer is used -- proving the rejection above was specifically
  // about self-approval, not a false-positive blocking every approval.
  await service.approveAdjustment(adjustment.id, FIXTURE.reviewerUserId);
  const afterRealApproval = await lotBalance();
  assert.equal(afterRealApproval, before - 1);
});

// Section 6, Reject: "Repeated rejection is handled safely." Not
// previously covered by any v227 test (SA-1 #6 only rejects once).
test('v229: repeated rejection is handled safely and does not corrupt the reservation', { skip: SKIP }, async () => {
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    { reason: 'v229 regression: repeated rejection', lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 1 }] } as never,
    FIXTURE.adminUserId,
  );
  await service.rejectAdjustment(adjustment.id, FIXTURE.reviewerUserId);
  await assert.rejects(() => service.rejectAdjustment(adjustment.id, FIXTURE.reviewerUserId));

  const statusRows: { status: string }[] = await dataSource.query(
    `SELECT status FROM inventory.stock_adjustments WHERE id = $1`,
    [adjustment.id],
  );
  assert.equal(statusRows[0].status, 'rejected');

  const reservationRows: { status: string }[] = await dataSource.query(
    `SELECT sr.status FROM inventory.stock_reservations sr
     JOIN inventory.stock_adjustment_lines sal ON sal.id = sr.source_line_id
     WHERE sal.adjustment_id = $1`,
    [adjustment.id],
  );
  assert.equal(reservationRows.length, 1);
  assert.equal(reservationRows[0].status, 'released');

  const ledgerRows: unknown[] = await dataSource.query(
    `SELECT id FROM inventory.stock_ledger WHERE source_document_type = 'adjustment' AND source_document_id = $1`,
    [adjustment.id],
  );
  assert.equal(ledgerRows.length, 0);

  const after = await lotBalance();
  assert.equal(after, before);
});

// Section 6, Create: "Client cannot impersonate another creator by
// submitting a different creator ID." CreateStockAdjustmentDto has no
// createdBy field at all (confirmed by reading the DTO) -- this
// regression-locks the actual, real-DB outcome: whatever id is passed as
// the second argument (the one the controller derives from
// @CurrentUser(), never from the request body) is what ends up stored.
test('v229: the adjustment\'s createdBy is always the authenticated caller, never client-suppliable', { skip: SKIP }, async () => {
  const { adjustment } = await service.createAdjustment(
    { reason: 'v229 regression: createdBy identity', lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 1 }] } as never,
    FIXTURE.adminUserId,
  );
  const rows: { created_by: string }[] = await dataSource.query(
    `SELECT created_by FROM inventory.stock_adjustments WHERE id = $1`,
    [adjustment.id],
  );
  assert.equal(rows[0].created_by, FIXTURE.adminUserId);
  await service.rejectAdjustment(adjustment.id, FIXTURE.reviewerUserId);
});

// [v229 -- Complete Stock Adjustment Authorization and Lifecycle
// Security Remediation] Section 6's "authenticated user without the
// required permission is rejected" / "user with the required permission
// can access" requirements, exercised against the REAL PermissionsService
// and the REAL seeded role grants (not a mock of what the grants should
// be) -- this is what actually proves the migration's grants work end
// to end, not just that the controller carries the right decorator
// (stock-adjustments.controller.spec.ts covers that, separately).
test('v229: real role grants -- Technician holds read/create but not approve; HR Officer holds none of the three', { skip: SKIP }, async () => {
  const technicianCodes = await permissionsService.getPermissionCodesForUser(FIXTURE.technicianUserId);
  assert.ok(technicianCodes.has('stock_adjustments.read'));
  assert.ok(technicianCodes.has('stock_adjustments.create'));
  assert.ok(!technicianCodes.has('stock_adjustments.approve'));

  const noPermissionCodes = await permissionsService.getPermissionCodesForUser(FIXTURE.noPermissionUserId);
  assert.ok(!noPermissionCodes.has('stock_adjustments.read'));
  assert.ok(!noPermissionCodes.has('stock_adjustments.create'));
  assert.ok(!noPermissionCodes.has('stock_adjustments.approve'));
});

test('v229: assertPermission rejects a Technician attempting to approve, and rejects a no-permission user for every action', { skip: SKIP }, async () => {
  await assert.rejects(() => permissionsService.assertPermission(FIXTURE.technicianUserId, 'stock_adjustments.approve'));
  // Technician legitimately holds read/create -- confirm those succeed
  // (no exception thrown) rather than assuming it from the grant alone.
  await permissionsService.assertPermission(FIXTURE.technicianUserId, 'stock_adjustments.read');
  await permissionsService.assertPermission(FIXTURE.technicianUserId, 'stock_adjustments.create');

  await assert.rejects(() => permissionsService.assertPermission(FIXTURE.noPermissionUserId, 'stock_adjustments.read'));
  await assert.rejects(() => permissionsService.assertPermission(FIXTURE.noPermissionUserId, 'stock_adjustments.create'));
  await assert.rejects(() => permissionsService.assertPermission(FIXTURE.noPermissionUserId, 'stock_adjustments.approve'));
});

test('v229: an authorized reviewer (Accountant, holds stock_adjustments.approve) can approve another user\'s pending adjustment end to end', { skip: SKIP }, async () => {
  await permissionsService.assertPermission(FIXTURE.reviewerUserId, 'stock_adjustments.approve');
  const before = await lotBalance();
  const { adjustment } = await service.createAdjustment(
    { reason: 'v229 regression: authorized reviewer end-to-end', lines: [{ lotId: FIXTURE.lotId, partId: FIXTURE.partId, quantity: 1 }] } as never,
    FIXTURE.technicianUserId,
  );
  await service.approveAdjustment(adjustment.id, FIXTURE.reviewerUserId);
  const after = await lotBalance();
  assert.equal(after, before - 1);
});
