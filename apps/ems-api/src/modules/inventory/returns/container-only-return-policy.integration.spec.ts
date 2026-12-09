import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { InventoryItemService } from '../items/items.service';
import { InventoryItem, ReturnPolicy } from '../items/entities/inventory-item.entity';
import { RequisitionsService } from '../requisitions/requisitions.service';
import { Requisition } from '../requisitions/entities/requisition.entity';
import { RequisitionLine } from '../requisitions/entities/requisition-line.entity';
import { ReturnsService } from './returns.service';
import { Return } from './entities/return.entity';
import { ReturnLine, ReturnLineCondition } from './entities/return-line.entity';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { DamagedItemsService } from '../damaged-items/damaged-items.service';
import { DamagedItem, DamagedItemStatus } from '../damaged-items/entities/damaged-item.entity';
import { DamagedItemStatusHistory } from '../damaged-items/entities/damaged-item-status-history.entity';
import { StockLedger } from '../stock-ledger/entities/stock-ledger.entity';
import { PermissionsService } from '../../auth/permissions.service';

// claude_prompt.txt ("Implementation Task -- Add `container_only`
// Inventory Return Policy"), Section 7: exercises the real
// InventoryItemService/RequisitionsService/ReturnsService classes (not
// mocks) end-to-end -- create item -> create requisition (FIFO-reserves
// via the existing trg_requisition_lines_reserve trigger) -> approve
// requisition (posts the issue via requisitions_on_status_change) ->
// create return -> approve return (the trigger this feature's own
// migrations change) -- against a real scratch database, same
// established pattern as every other *.integration.spec.ts in this
// codebase. Skips entirely (no connection attempted) unless DB_DATABASE
// is explicitly set to a non-cirrus_db scratch database.
//
// claude_prompt.txt ("Implement Container-Only Return Policy Changes"):
// container_only's quantity/stock-effect rules were substantially revised
// this round (partial returns now allowed; stock credit now posted
// instead of skipped) -- every container_only test below was rewritten
// against the new behavior, run against a fresh scratch database created
// from the current schema dump this same round (CLAUDE.md's standing
// "scratch DBs only, dropped afterwards" rule), not merely authored --
// see the implementation report for the exact command sequence and
// pass/fail counts.
//
// claude_prompt.txt ("Fix Container-Only Return Condition Handling"): the
// previous round's "credit regardless of condition" decision was wrong --
// `good` credits immediately, `damaged` now goes through the EXISTING,
// policy-agnostic damaged_items quarantine + DamagedItemsService.markGood()/
// deactivate() workflow (unchanged code, confirmed reusable as-is), and
// `lost` never credits and never quarantines. The condition-specific
// stock-effect tests below were rewritten accordingly; the quantity/
// settlement tests above this comment are untouched, since this round
// does not change them.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let itemService: InventoryItemService;
let requisitionsService: RequisitionsService;
let returnsService: ReturnsService;
let damagedItemsService: DamagedItemsService;

// Same real seeded FK targets as items-activation-reorder-point.integration.spec.ts
// (confirmed present in schema_dump_55(with_data)_backup.sql) -- reused
// only as valid foreign keys for the fresh items/requisitions/returns
// this file creates.
const FK = {
  brandId: '5741b013-e4df-4a08-89e9-5e11c2d6351b',
  categoryId: '2271a7d1-9bb1-414b-88eb-d548ac5c2406',
  unitId: '483ad8ca-8be1-49dd-87a0-078063f575d8',
  companyId: '053fedf9-3d0d-49aa-b1aa-f7940edf16ca',
  adminUserId: '0a014319-191c-47cf-97a5-a1a173c201b7',
};

// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: Return Workflow
// Implementation"): ReturnsService.approveReturn() now rejects
// self-approval. This file's own tests are about container_only
// quantity/condition behavior, not authorization, so approval here uses
// a second, real seeded user distinct from FK.adminUserId (the creator
// throughout this file) purely to keep exercising what this file is
// actually testing, rather than tripping the new, unrelated self-approval
// rule.
let reviewerUserId: string;

function uniquePartCode(): string {
  return 'V232X' + randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase();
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
    entities: [InventoryItem, Requisition, RequisitionLine, Return, ReturnLine, DamagedItem, DamagedItemStatusHistory, StockLedger],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
  itemService = new InventoryItemService(dataSource.getRepository(InventoryItem), dataSource);
  const requestExpiryService = new RequestExpiryService(dataSource);
  const permissionsService = new PermissionsService(dataSource);
  requisitionsService = new RequisitionsService(dataSource, requestExpiryService);
  returnsService = new ReturnsService(dataSource, requestExpiryService, permissionsService);
  damagedItemsService = new DamagedItemsService(dataSource);

  // See return-workflow-phase2.integration.spec.ts's own before() comment:
  // this scratch DB's seed data has zero users assigned to Manager/Owner;
  // the one real seeded Admin user (distinct from FK.adminUserId, which
  // actually holds 'Sales Marketing') is used as the reviewer instead.
  const [reviewerRow] = await dataSource.query(
    `SELECT u.id FROM core.users u JOIN core.user_roles ur ON ur.user_id = u.id
     JOIN core.roles r ON r.id = ur.role_id WHERE r.name = 'Admin' AND u.id <> $1 LIMIT 1`,
    [FK.adminUserId],
  );
  reviewerUserId = reviewerRow?.id;
  if (!reviewerUserId) throw new Error('Expected a seeded Admin user distinct from FK.adminUserId');
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

async function createItem(returnPolicy: ReturnPolicy) {
  return itemService.create({
    description: 'v232-impl container_only test item',
    partCode: uniquePartCode(),
    brandId: FK.brandId,
    categoryId: FK.categoryId,
    unitId: FK.unitId,
    companyId: FK.companyId,
    unitPrice: 10,
    returnPolicy,
    createdBy: FK.adminUserId,
  } as never);
}

async function stockUp(partId: string, quantity: number): Promise<void> {
  const [lotRow] = await dataSource.query(
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V232X-TEST') RETURNING id`,
    [FK.adminUserId],
  );
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, $3, 1, 1)`,
    [lotRow.id, partId, quantity],
  );
}

// Issues `quantity` of a fresh item under the given policy to FK.adminUserId
// (requisition created and approved) and returns the resulting
// requisitionLineId plus the item itself, ready for a return to be
// submitted against.
async function issueItem(returnPolicy: ReturnPolicy, quantity: number) {
  const item = await createItem(returnPolicy);
  await stockUp(item.id, quantity + 100); // ample stock, never the binding constraint in these tests
  const { requisition, lines } = (await requisitionsService.createRequisition(
    { lines: [{ partId: item.id, quantity }] } as never,
    FK.adminUserId,
  ))!;
  await requisitionsService.approveRequisition(requisition.id, FK.adminUserId);
  return { item, requisitionLineId: lines[0].id };
}

async function submitAndApproveReturn(requisitionLineId: string, quantity: number, condition?: ReturnLineCondition, remark?: string) {
  const created = (await returnsService.createReturn(
    { lines: [{ requisitionLineId, quantity, condition, remark }] } as never,
    FK.adminUserId,
  ))!;
  return returnsService.approveReturn(created.return.id, reviewerUserId);
}

async function stockLedgerCount(partId: string): Promise<number> {
  const [{ count }] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.stock_ledger WHERE part_id = $1`, [partId]);
  return Number(count);
}

async function damagedItemsCount(partId: string): Promise<number> {
  const [{ count }] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.damaged_items WHERE part_id = $1`, [partId]);
  return Number(count);
}

// claude_prompt.txt ("Fix Container-Only Return Condition Handling"): the
// newest damaged_items row for a part, so a test can fetch its id and
// drive it through DamagedItemsService's own markGood()/deactivate() --
// exercising the actual decision workflow, not just confirming the row's
// creation.
async function latestDamagedItem(partId: string): Promise<{ id: string; status: string; quantity: string } | null> {
  const rows: { id: string; status: string; quantity: string }[] = await dataSource.query(
    `SELECT id, status, quantity::text AS quantity FROM inventory.damaged_items WHERE part_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [partId],
  );
  return rows[0] ?? null;
}

// claude_prompt.txt ("Implement Container-Only Return Policy Changes"):
// the newest stock_ledger row's own movement_type/quantity, so a test can
// assert exactly what was posted for the actual (possibly partial)
// returned quantity, not merely that the row count changed.
async function latestStockLedgerRow(partId: string): Promise<{ movementType: string; quantity: string } | null> {
  const rows: { movementType: string; quantity: string }[] = await dataSource.query(
    `SELECT movement_type AS "movementType", quantity::text AS quantity
     FROM inventory.stock_ledger WHERE part_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`,
    [partId],
  );
  return rows[0] ?? null;
}

// Same outstanding-quantity query as the current dashboard.service.ts
// getMonthly() (the container_only CASE this round added) -- inlined here,
// not imported, to keep this file's existing self-contained "exercise the
// real services/SQL shape directly" pattern; kept byte-for-byte in sync
// with dashboard.service.ts's own query by direct comparison at review
// time, not by shared code.
async function outstandingQuantityFor(requisitionLineId: string): Promise<number> {
  const rows: { outstandingQuantity: string }[] = await dataSource.query(
    `
    SELECT (CASE
      WHEN i.return_policy = 'container_only' AND ret_sum.returned IS NOT NULL THEN 0
      ELSE rl.quantity - COALESCE(ret_sum.returned, 0)
    END)::text AS "outstandingQuantity"
    FROM inventory.requisition_lines rl
    JOIN inventory.requisitions r ON r.id = rl.requisition_id AND r.status = 'approved'
    JOIN inventory.items i ON i.id = rl.part_id AND i.return_policy <> 'none'
    LEFT JOIN (
      SELECT rtl.requisition_line_id, SUM(rtl.quantity) AS returned
      FROM inventory.return_lines rtl
      JOIN inventory.returns rt ON rt.id = rtl.return_id AND rt.status = 'approved'
      GROUP BY rtl.requisition_line_id
    ) ret_sum ON ret_sum.requisition_line_id = rl.id
    WHERE rl.id = $1
    `,
    [requisitionLineId],
  );
  return Number(rows[0]?.outstandingQuantity ?? NaN);
}

// --- container_only (new business rules, this round) ---

test('container_only: a partial return (less than the issued quantity) is accepted -- Issued 25 / Returned 20, from the task\'s own example', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  const approved = await submitAndApproveReturn(requisitionLineId, 20, ReturnLineCondition.GOOD);
  assert.equal(approved.status, 'approved');
});

test('container_only: a full return (equal to the issued quantity) is still accepted', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  const approved = await submitAndApproveReturn(requisitionLineId, 25, ReturnLineCondition.GOOD);
  assert.equal(approved.status, 'approved');
});

test('container_only: zero and negative return quantities are rejected (pre-existing column CHECK, confirmed to also cover this policy)', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  // Rejected by the DTO's own @Min(0.001) before this even reaches the
  // database -- asserted here against the real ReturnsService.createReturn,
  // not a unit-level DTO test, to confirm the full path for this policy.
  await assert.rejects(() => returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 0, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId));
  await assert.rejects(() => returnsService.createReturn({ lines: [{ requisitionLineId, quantity: -5, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId));
});

test('container_only: a quantity greater than the issued quantity is rejected', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  await assert.rejects(
    () => submitAndApproveReturn(requisitionLineId, 30, ReturnLineCondition.GOOD),
    (err: { status?: number; message?: string }) => {
      assert.equal(err.status, 400);
      // claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: Return
      // Workflow Implementation"): this is now rejected at CREATION
      // (return_lines_validate_capacity), not approval -- the new
      // capacity-reservation trigger's own message text, not the
      // approval trigger's. The underlying behavior (rejected) is
      // unchanged; only the message and the point of rejection moved
      // earlier, per this round's own "reserves quantities for valid
      // pending returns" requirement.
      assert.match(err.message ?? '', /Container return quantity cannot exceed the actual issued quantity/);
      return true;
    },
  );
});

test('container_only: a second Return Request against the same issued line is rejected after approval, even when the first was only partial', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  await submitAndApproveReturn(requisitionLineId, 20, ReturnLineCondition.GOOD);
  await assert.rejects(
    () => submitAndApproveReturn(requisitionLineId, 5, ReturnLineCondition.GOOD),
    (err: { status?: number; message?: string }) => {
      assert.equal(err.status, 400);
      // Rejected at creation now (the slot is already used by the prior
      // approved return) -- see this file's own comment above.
      assert.match(err.message ?? '', /already been used or is reserved by a pending return/);
      return true;
    },
  );
});

test('container_only: approval settles outstandingQuantity to zero even though the actual returned quantity is partial (Issued 25 / Returned 20)', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  assert.equal(await outstandingQuantityFor(requisitionLineId), 25, 'before any return, the full issued quantity is outstanding');
  await submitAndApproveReturn(requisitionLineId, 20, ReturnLineCondition.GOOD);
  assert.equal(await outstandingQuantityFor(requisitionLineId), 0, 'settled -- outstanding reads 0 despite only 20 of 25 actually being returned');

  // The real returned quantity must still be the true 20, not silently
  // rewritten to 25 -- queried directly, independent of the
  // outstandingQuantity helper above.
  const [{ returned }]: { returned: string }[] = await dataSource.query(
    `SELECT COALESCE(SUM(rtl.quantity), 0)::text AS returned
     FROM inventory.return_lines rtl JOIN inventory.returns rt ON rt.id = rtl.return_id AND rt.status = 'approved'
     WHERE rtl.requisition_line_id = $1`,
    [requisitionLineId],
  );
  assert.equal(Number(returned), 20, 'the actual returned quantity is preserved in the records, never falsely inflated to the issued quantity');
});

test('container_only: exactly one Return stock_ledger entry is created, for the actual (partial) returned quantity -- no second entry for the consumed remainder', { skip: SKIP }, async () => {
  const { item, requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  const before = await stockLedgerCount(item.id);
  await submitAndApproveReturn(requisitionLineId, 20, ReturnLineCondition.GOOD);
  const after = await stockLedgerCount(item.id);
  assert.equal(after, before + 1, 'exactly one new stock_ledger row, not two (no separate consumption entry for the remaining 5)');
  const row = await latestStockLedgerRow(item.id);
  assert.equal(row?.movementType, 'return');
  assert.equal(Number(row?.quantity), 20, 'the ledger entry is for the actual returned quantity (20), never the issued quantity (25)');
});

test('container_only: no consumption-type ledger entry exists for the unreturned remainder -- the ledger has no such movement type at all', { skip: SKIP }, async () => {
  const { item, requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  await submitAndApproveReturn(requisitionLineId, 20, ReturnLineCondition.GOOD);
  const movementTypes: { movementType: string }[] = await dataSource.query(
    `SELECT DISTINCT movement_type AS "movementType" FROM inventory.stock_ledger WHERE part_id = $1`,
    [item.id],
  );
  // inventory.ledger_movement_type only ever has 'receipt' / 'requisition'
  // / 'return' / 'sale' -- a 'consumption' value is not merely unused by
  // this trigger, it does not exist in the enum, so this query's own
  // result set structurally cannot contain one. Asserted directly rather
  // than assumed. Unaffected by this round's condition-handling fix.
  assert.ok(movementTypes.every((row) => row.movementType !== 'consumption'));
  assert.ok(movementTypes.some((row) => row.movementType === 'return'), 'the actual return credit was posted');
});

// --- condition-specific stock handling (this round's own fix) ---

test('container_only + damaged: approval does NOT immediately increase stock, and enters the existing damaged-item workflow', { skip: SKIP }, async () => {
  const { item, requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  const ledgerBefore = await stockLedgerCount(item.id);
  const damagedBefore = await damagedItemsCount(item.id);
  await submitAndApproveReturn(requisitionLineId, 20, ReturnLineCondition.DAMAGED, 'container damaged remark');
  assert.equal(await stockLedgerCount(item.id), ledgerBefore, 'a damaged container_only return must not immediately credit stock');
  assert.equal(await damagedItemsCount(item.id), damagedBefore + 1, 'exactly one damaged_items row is created, via the same existing quarantine mechanism every other policy already uses');
  const row = await latestDamagedItem(item.id);
  assert.equal(row?.status, DamagedItemStatus.DAMAGED, 'the new row starts in the damaged status, awaiting a decision, same as the pre-existing workflow');
  assert.equal(Number(row?.quantity), 20, 'the quarantined quantity is the actual returned quantity (20), never the issued quantity (25)');
});

test('container_only + damaged: the existing decision workflow remains functional -- DamagedItemsService.markGood() resolves it and applies the normal stock-handling behavior', { skip: SKIP }, async () => {
  const { item, requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  await submitAndApproveReturn(requisitionLineId, 20, ReturnLineCondition.DAMAGED, 'container damaged remark, later confirmed usable');
  const quarantined = await latestDamagedItem(item.id);
  assert.ok(quarantined, 'a damaged_items row must exist to resolve');

  const ledgerBeforeDecision = await stockLedgerCount(item.id);
  // Exercises the real, unmodified DamagedItemsService.markGood() -- the
  // actual decision process, not merely the row's creation -- confirming
  // it is reusable as-is for a container_only-sourced damaged_items row
  // (it reads item.partId/item.lotId/item.quantity/item.returnLineId only,
  // never return_policy, so it was already policy-agnostic before this
  // round and needed no change).
  const resolved = await damagedItemsService.markGood(quarantined!.id, FK.adminUserId);
  assert.equal(resolved.status, DamagedItemStatus.GOOD, 'markGood() transitions the row to good, exactly as it already does for any other policy');

  const ledgerAfterDecision = await stockLedgerCount(item.id);
  assert.equal(ledgerAfterDecision, ledgerBeforeDecision + 1, 'the normal stock-handling behavior of markGood() -- posting exactly one return credit at resolution time, not at approval time -- fires correctly for a container_only-sourced row');
  const row = await latestStockLedgerRow(item.id);
  assert.equal(row?.movementType, 'return');
  assert.equal(Number(row?.quantity), 20, 'the eventual credit is for the actual returned quantity, same as the quarantined amount');
});

test('container_only + lost: approval creates no Stock Ledger entry and no damaged_items record', { skip: SKIP }, async () => {
  const { item, requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  const ledgerBefore = await stockLedgerCount(item.id);
  const damagedBefore = await damagedItemsCount(item.id);
  await submitAndApproveReturn(requisitionLineId, 20, ReturnLineCondition.LOST);
  assert.equal(await stockLedgerCount(item.id), ledgerBefore, 'a lost container_only return must never credit stock, under any circumstances');
  assert.equal(await damagedItemsCount(item.id), damagedBefore, 'a lost container_only return must never create a damaged_items record');
});

test('container_only + lost: the submitted remark is preserved as the record of the loss', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  const remarkText = 'container lost in transit, confirmed by site supervisor';
  const created = (await returnsService.createReturn(
    { lines: [{ requisitionLineId, quantity: 20, condition: ReturnLineCondition.LOST, remark: remarkText }] } as never,
    FK.adminUserId,
  ))!;
  await returnsService.approveReturn(created.return.id, reviewerUserId);
  const [{ remark }]: { remark: string | null }[] = await dataSource.query(
    `SELECT remark FROM inventory.return_lines WHERE id = $1`,
    [created.lines[0].id],
  );
  assert.equal(remark, remarkText, 'the submitted remark remains on the return_line, unmodified, as the only record of the loss');
});

test('container_only: all three conditions preserve the actual returned quantity -- never silently rewritten to the issued quantity', { skip: SKIP }, async () => {
  for (const condition of [ReturnLineCondition.GOOD, ReturnLineCondition.DAMAGED, ReturnLineCondition.LOST]) {
    const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
    await submitAndApproveReturn(requisitionLineId, 20, condition, condition === ReturnLineCondition.DAMAGED ? 'remark' : undefined);
    const [{ returned }]: { returned: string }[] = await dataSource.query(
      `SELECT COALESCE(SUM(rtl.quantity), 0)::text AS returned
       FROM inventory.return_lines rtl JOIN inventory.returns rt ON rt.id = rtl.return_id AND rt.status = 'approved'
       WHERE rtl.requisition_line_id = $1`,
      [requisitionLineId],
    );
    assert.equal(Number(returned), 20, `condition=${condition} must preserve the real returned quantity (20), never the issued quantity (25)`);
  }
});

test('container_only: all three conditions settle the return obligation -- a second request is rejected regardless of the first request\'s condition', { skip: SKIP }, async () => {
  for (const condition of [ReturnLineCondition.GOOD, ReturnLineCondition.DAMAGED, ReturnLineCondition.LOST]) {
    const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
    await submitAndApproveReturn(requisitionLineId, 20, condition, condition === ReturnLineCondition.DAMAGED ? 'remark' : undefined);
    assert.equal(await outstandingQuantityFor(requisitionLineId), 0, `condition=${condition} must settle outstandingQuantity to zero`);
    await assert.rejects(
      () => submitAndApproveReturn(requisitionLineId, 5, ReturnLineCondition.GOOD),
      (err: { status?: number; message?: string }) => {
        assert.equal(err.status, 400);
        // Rejected at creation now -- see the earlier similarly-named
        // test's own comment in this file for why.
        assert.match(err.message ?? '', /already been used or is reserved by a pending return/);
        return true;
      },
      `condition=${condition} must still reject a second request after approval`,
    );
  }
});

test('container_only: the existing damaged-remark requirement is still enforced -- a damaged line with no remark is rejected at creation', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  await assert.rejects(
    () => returnsService.createReturn(
      { lines: [{ requisitionLineId, quantity: 20, condition: ReturnLineCondition.DAMAGED }] } as never,
      FK.adminUserId,
    ),
  );
});

// --- Regression: full, partial, none retain their existing behavior ---

test('regression (full): full-return validation and stock-credit behavior unchanged', { skip: SKIP }, async () => {
  const { item, requisitionLineId } = await issueItem(ReturnPolicy.FULL, 25);
  const before = await stockLedgerCount(item.id);
  const underQuantity = (await returnsService.createReturn(
    { lines: [{ requisitionLineId, quantity: 10, condition: ReturnLineCondition.GOOD }] } as never,
    FK.adminUserId,
  ))!;
  await assert.rejects(
    () => returnsService.approveReturn(underQuantity.return.id, reviewerUserId),
    (err: { status?: number; message?: string }) => {
      assert.equal(err.status, 400);
      // Full's exact-equality requirement is still rejected, now at
      // approval (deferred from creation -- see
      // 1796195000000-ReturnWorkflowPhase2.ts's own top comment for why
      // a multi-line full return cannot be exact-equality-checked
      // per-row at creation); the message text changed, the rejection
      // did not.
      assert.match(err.message ?? '', /must be returned in full \(actual issued quantity\), in one request/);
      return true;
    },
  );
  // claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: Return Workflow
  // Implementation"): the failed approval above rolled back, so
  // underQuantity's own return is still 'pending' and still holds full's
  // one reservation slot (reserved at creation, per this round's own
  // design) -- it must be explicitly rejected before a corrected retry
  // can be created, exactly as a real user correcting a mistaken amount
  // would need to.
  await returnsService.rejectReturn(underQuantity.return.id, reviewerUserId);
  const approved = await submitAndApproveReturn(requisitionLineId, 25, ReturnLineCondition.GOOD);
  assert.equal(approved.status, 'approved');
  assert.equal(await stockLedgerCount(item.id), before + 1, 'a good-condition full return still credits stock, exactly as before this feature');
});

test('regression (partial): cumulative partial-return behavior unchanged', { skip: SKIP }, async () => {
  const { item, requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 25);
  // Baseline already includes the stockUp() lot_lines insert's own
  // automatic 'receipt' stock_ledger row plus the requisition approval's
  // 'requisition' issue row -- captured here, before either return, so
  // the assertion below is a delta (same convention every other test in
  // this file uses), not an absolute count that would wrongly assume a
  // fixture-free part starts at 0 ledger rows.
  const before = await stockLedgerCount(item.id);
  await submitAndApproveReturn(requisitionLineId, 10, ReturnLineCondition.GOOD);
  await submitAndApproveReturn(requisitionLineId, 10, ReturnLineCondition.GOOD);
  assert.equal(await stockLedgerCount(item.id), before + 2, 'two separate partial good-condition returns still each credit stock independently');
  await assert.rejects(
    () => submitAndApproveReturn(requisitionLineId, 10, ReturnLineCondition.GOOD),
    (err: { status?: number; message?: string }) => {
      assert.equal(err.status, 400);
      // Rejected at creation now (the capacity check runs there too) --
      // the message text changed to reflect "actually issued" instead
      // of "originally issued," per this round's own basis change.
      assert.match(err.message ?? '', /would exceed the quantity actually issued or already reserved/);
      return true;
    },
  );
});

test('regression (none): returns remain prohibited', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.NONE, 25);
  await assert.rejects(
    () => submitAndApproveReturn(requisitionLineId, 25, ReturnLineCondition.GOOD),
    (err: { status?: number; message?: string }) => {
      assert.equal(err.status, 400);
      assert.match(err.message ?? '', /return policy does not allow returns/);
      return true;
    },
  );
});
