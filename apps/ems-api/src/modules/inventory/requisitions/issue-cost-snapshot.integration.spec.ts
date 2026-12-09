import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { InventoryItemService } from '../items/items.service';
import { InventoryItem, ReturnPolicy } from '../items/entities/inventory-item.entity';
import { ItemLotsService } from '../item-lots/item-lots.service';
import { Lot } from '../item-lots/entities/lot.entity';
import { LotLine } from '../item-lots/entities/lot-line.entity';
import { RequisitionsService } from './requisitions.service';
import { Requisition } from './entities/requisition.entity';
import { RequisitionLine } from './entities/requisition-line.entity';
import { ReturnsService } from '../returns/returns.service';
import { Return } from '../returns/entities/return.entity';
import { ReturnLine } from '../returns/entities/return-line.entity';
import { ReturnLineLotAllocation } from '../returns/entities/return-line-lot-allocation.entity';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { StockLedger } from '../stock-ledger/entities/stock-ledger.entity';
import { PermissionsService } from '../../auth/permissions.service';
import { WorkOrder } from '../../work-orders/entities/work-order.entity';

// claude_prompt.txt ("Issue 5 -- Requisition Line Unit Cost Snapshot,
// Phase 2: Implementation"), Testing Requirements 1-9, 11, 12: exercises
// the real InventoryItemService/ItemLotsService/RequisitionsService/
// ReturnsService/PermissionsService classes (not mocks) against a real
// scratch database, same established pattern as every other integration
// spec in this session. Skips entirely unless DB_DATABASE is explicitly
// set to a non-cirrus_db scratch database.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let itemService: InventoryItemService;
let itemLotsService: ItemLotsService;
let requisitionsService: RequisitionsService;
let returnsService: ReturnsService;

const FK = {
  brandId: '5741b013-e4df-4a08-89e9-5e11c2d6351b',
  categoryId: '2271a7d1-9bb1-414b-88eb-d548ac5c2406',
  unitId: '483ad8ca-8be1-49dd-87a0-078063f575d8',
  companyId: '053fedf9-3d0d-49aa-b1aa-f7940edf16ca',
  adminUserId: '0a014319-191c-47cf-97a5-a1a173c201b7',
};

let delegateUserId: string;

function uniquePartCode(): string {
  return 'PH5X' + randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase();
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
    entities: [InventoryItem, Lot, LotLine, Requisition, RequisitionLine, Return, ReturnLine, ReturnLineLotAllocation, StockLedger, WorkOrder],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
  itemService = new InventoryItemService(dataSource.getRepository(InventoryItem), dataSource);
  itemLotsService = new ItemLotsService(
    dataSource.getRepository(Lot),
    dataSource.getRepository(LotLine),
    dataSource.getRepository(InventoryItem),
    dataSource,
  );
  const requestExpiryService = new RequestExpiryService(dataSource);
  const permissionsService = new PermissionsService(dataSource);
  requisitionsService = new RequisitionsService(dataSource, requestExpiryService);
  returnsService = new ReturnsService(dataSource, requestExpiryService, permissionsService);

  const [adminRow] = await dataSource.query(
    `SELECT u.id FROM core.users u JOIN core.user_roles ur ON ur.user_id = u.id
     JOIN core.roles r ON r.id = ur.role_id WHERE r.name = 'Admin' AND u.id <> $1 LIMIT 1`,
    [FK.adminUserId],
  );
  delegateUserId = adminRow?.id;
  assert.ok(delegateUserId, 'Expected a seeded Admin user distinct from FK.adminUserId');
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

async function createItem(returnPolicy: ReturnPolicy = ReturnPolicy.PARTIAL) {
  return itemService.create({
    description: 'Issue5 cost-snapshot test item',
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

// Goes through the REAL ItemLotsService.create() -- not a raw SQL
// shortcut -- so Testing Requirement 10 ("existing receiving workflows
// continue to work without unintended regression") is exercised against
// the actual production receiving code path, not a stand-in.
async function receiveLot(partId: string, quantity: number, costPerUnit: number): Promise<{ lotId: string; lotLineId: string }> {
  const result = await itemLotsService.create(
    { poNumber: 'PH5X-' + randomUUID().slice(0, 8), lines: [{ partId, quantity, costPerUnit }] } as never,
    FK.adminUserId,
  );
  return { lotId: result.id, lotLineId: result.lines[0].id };
}

async function issueQuantity(partId: string, quantity: number, requestedBy: string = FK.adminUserId) {
  const { requisition, lines } = (await requisitionsService.createRequisition(
    { lines: [{ partId, quantity }] } as never,
    requestedBy,
  ))!;
  await requisitionsService.approveRequisition(requisition.id, FK.adminUserId);
  return { requisitionLineId: lines[0].id };
}

async function issueLedgerRows(requisitionLineId: string): Promise<{ id: string; lot_id: string; quantity: string; cost_per_unit_snapshot: string | null }[]> {
  return dataSource.query(
    `SELECT id, lot_id, quantity, cost_per_unit_snapshot FROM inventory.stock_ledger
     WHERE source_document_type = 'requisition' AND movement_type = 'requisition' AND source_document_line_id = $1
     ORDER BY created_at ASC, id ASC`,
    [requisitionLineId],
  );
}

// ===========================================================================
// 1. Single-Lot Requisition captures the correct Lot cost.
// ===========================================================================

test('a single-Lot Requisition captures that exact Lot\'s cost_per_unit on the issue ledger row', { skip: SKIP }, async () => {
  const item = await createItem();
  await receiveLot(item.id, 20, 37.5);
  const { requisitionLineId } = await issueQuantity(item.id, 5);

  const rows = await issueLedgerRows(requisitionLineId);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].cost_per_unit_snapshot, '37.50');
});

// ===========================================================================
// 2/3. Multi-Lot Requisition captures each Lot's own cost; never averaged.
// ===========================================================================

test('a multi-Lot Requisition captures each Lot\'s OWN cost, never an average', { skip: SKIP }, async () => {
  const item = await createItem();
  await receiveLot(item.id, 3, 10); // first lot, received first -- FIFO picks this one first
  await receiveLot(item.id, 4, 25); // second lot, different cost
  const { requisitionLineId } = await issueQuantity(item.id, 6); // spans both lots: 3 + 3

  const rows = await issueLedgerRows(requisitionLineId);
  assert.equal(rows.length, 2, 'expected the issue to split across both lots');

  const costs = rows.map((r) => r.cost_per_unit_snapshot).sort();
  assert.deepEqual(costs, ['10.00', '25.00'], 'each row must carry its OWN lot\'s cost -- not an average (would be 17.50) and not swapped');

  const totalQty = rows.reduce((sum, r) => sum + Number(r.quantity), 0);
  assert.equal(totalQty, -6, 'quantities themselves are unaffected by this change');
});

// ===========================================================================
// 4/8. Issue cost remains unchanged after subsequent unrelated price
// changes (selling price AND a later lot's different cost).
// ===========================================================================

test('issue cost is frozen -- unaffected by a later selling-price change or a later lot received at a different cost', { skip: SKIP }, async () => {
  const item = await createItem();
  await receiveLot(item.id, 10, 50);
  const { requisitionLineId } = await issueQuantity(item.id, 2);

  const before = await issueLedgerRows(requisitionLineId);
  assert.equal(before[0].cost_per_unit_snapshot, '50.00');

  // Unrelated changes after the fact: selling price (master data) and a
  // brand-new lot at a very different cost.
  await dataSource.query(`UPDATE inventory.items SET unit_price = 999, updated_by = $2 WHERE id = $1`, [item.id, FK.adminUserId]);
  await receiveLot(item.id, 100, 1.23);

  const after = await issueLedgerRows(requisitionLineId);
  assert.equal(after[0].cost_per_unit_snapshot, '50.00', 'the historical issue row\'s own snapshot must not change');
  assert.equal(after.length, before.length, 'no new row should appear on the historical requisition line');
});

// ===========================================================================
// 5/6. Return cost calculation: partial Return, and a Return spanning
// multiple issue Lots.
// ===========================================================================

test('a partial Return uses the original issue cost multiplied by the returned quantity', { skip: SKIP }, async () => {
  const item = await createItem();
  await receiveLot(item.id, 10, 40);
  const { requisitionLineId } = await issueQuantity(item.id, 8);

  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 3 }] } as never, FK.adminUserId);
  await returnsService.approveReturn(created!.return.id, delegateUserId);

  const detail = await returnsService.findOne(created!.return.id);
  const allocations = detail.lines[0].allocations as unknown as { quantity: string; costPerUnitSnapshot: string | null; reversedCost: string | null }[];
  assert.equal(allocations.length, 1);
  assert.equal(allocations[0].costPerUnitSnapshot, '40.00');
  assert.equal(allocations[0].quantity, '3.000');
  assert.equal(allocations[0].reversedCost, '120.00', '40.00 * 3 = 120.00 -- not the full issued quantity (8) and not the current lot cost');
});

test('a Return spanning multiple original issue Lots reverses EACH slice at its own source issue\'s cost', { skip: SKIP }, async () => {
  const item = await createItem();
  await receiveLot(item.id, 3, 10);
  await receiveLot(item.id, 4, 25);
  const { requisitionLineId } = await issueQuantity(item.id, 6); // 3 @ 10, 3 @ 25

  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 6 }] } as never, FK.adminUserId);
  await returnsService.approveReturn(created!.return.id, delegateUserId);

  const detail = await returnsService.findOne(created!.return.id);
  const allocations = detail.lines[0].allocations as unknown as { quantity: string; costPerUnitSnapshot: string | null; reversedCost: string | null }[];
  assert.equal(allocations.length, 2, 'expected the return to span both original issue lots');

  const byCost = allocations.sort((a, b) => Number(a.costPerUnitSnapshot) - Number(b.costPerUnitSnapshot));
  assert.equal(byCost[0].costPerUnitSnapshot, '10.00');
  assert.equal(byCost[0].reversedCost, '30.00'); // 10 * 3
  assert.equal(byCost[1].costPerUnitSnapshot, '25.00');
  assert.equal(byCost[1].reversedCost, '75.00'); // 25 * 3

  const totalReversed = allocations.reduce((sum, a) => sum + Number(a.reversedCost), 0);
  assert.equal(totalReversed, 105, 'the two slices must never be averaged into one blended cost (would be 17.50 * 6 = 105 coincidentally here by sum, but each slice is independently correct, not derived from an average)');
});

// ===========================================================================
// 7. Legacy issue rows with NULL snapshots remain unknown.
// ===========================================================================

test('a legacy issue row with a NULL cost snapshot is represented as unknown, never substituted', { skip: SKIP }, async () => {
  // claude_prompt.txt: `inventory.stock_ledger` is itself append-only (a
  // pre-existing, unrelated protection this round does not touch) -- a
  // genuine historical row cannot be reproduced by issuing normally and
  // then clearing its snapshot via UPDATE, since that UPDATE is rejected
  // at the database level (confirmed directly: attempting it raises
  // "insert-only"). A true pre-1796198000000 row is instead simulated the
  // only way that is actually possible: pre-consume the FIFO reservation
  // by hand (stock_reservations itself is not append-only) so that
  // requisitions_on_status_change()'s own approval loop finds nothing
  // active left to process, then INSERT the one issue ledger row myself,
  // with cost_per_unit_snapshot explicitly NULL from the start -- an
  // INSERT, not an UPDATE, so it is not blocked, and it is exactly the
  // shape a real pre-migration row would have.
  const item = await createItem();
  await receiveLot(item.id, 10, 60);
  const { requisition, lines } = (await requisitionsService.createRequisition(
    { lines: [{ partId: item.id, quantity: 4 }] } as never,
    FK.adminUserId,
  ))!;
  const requisitionLineId = lines[0].id;

  const [reservation] = await dataSource.query(
    `SELECT id, part_id, lot_id, quantity FROM inventory.stock_reservations
     WHERE source_type = 'requisition' AND source_line_id = $1 AND status = 'active'`,
    [requisitionLineId],
  );
  await dataSource.query(`UPDATE inventory.stock_reservations SET status = 'consumed' WHERE id = $1`, [reservation.id]);
  await dataSource.query(
    `INSERT INTO inventory.stock_ledger (
       part_id, lot_id, movement_type, quantity,
       source_document_type, source_document_id, source_document_line_id, actor, cost_per_unit_snapshot
     ) VALUES ($1, $2, 'requisition', $3, 'requisition', $4, $5, $6, NULL)`,
    [reservation.part_id, reservation.lot_id, -reservation.quantity, requisition.id, requisitionLineId, FK.adminUserId],
  );
  // Flips status to 'approved' -- the trigger's own loop now finds zero
  // active reservations (already consumed above) and inserts nothing,
  // so this does not create a second, conflicting ledger row.
  await requisitionsService.approveRequisition(requisition.id, FK.adminUserId);

  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2 }] } as never, FK.adminUserId);
  await returnsService.approveReturn(created!.return.id, delegateUserId);

  const detail = await returnsService.findOne(created!.return.id);
  const allocations = detail.lines[0].allocations as unknown as { costPerUnitSnapshot: string | null; reversedCost: string | null }[];
  assert.equal(allocations[0].costPerUnitSnapshot, null);
  assert.equal(allocations[0].reversedCost, null, 'a NULL snapshot must never be silently treated as zero, or substituted with the current lot cost (60.00)');
});

// ===========================================================================
// 9. Lot cost UPDATE and DELETE protections work.
// ===========================================================================

test('inventory.lot_lines rejects UPDATE and DELETE at the database level', { skip: SKIP }, async () => {
  const item = await createItem();
  const { lotLineId } = await receiveLot(item.id, 5, 15);

  await assert.rejects(
    () => dataSource.query(`UPDATE inventory.lot_lines SET cost_per_unit = 999 WHERE id = $1`, [lotLineId]),
    /append-only/i,
  );
  await assert.rejects(
    () => dataSource.query(`DELETE FROM inventory.lot_lines WHERE id = $1`, [lotLineId]),
    /append-only/i,
  );

  const [row] = await dataSource.query(`SELECT cost_per_unit FROM inventory.lot_lines WHERE id = $1`, [lotLineId]);
  assert.equal(row.cost_per_unit, '15.00', 'the rejected UPDATE must not have partially applied');
});

// ===========================================================================
// 10. Existing receiving workflow continues to work (real ItemLotsService).
// ===========================================================================

test('ItemLotsService.create() (the real receiving workflow) still works end to end, selling price unaffected', { skip: SKIP }, async () => {
  const item = await createItem();
  const result = await itemLotsService.create(
    { poNumber: 'PH5X-RECV-TEST', lines: [{ partId: item.id, quantity: 12, costPerUnit: 22.5, sellingPrice: 10 }] } as never,
    FK.adminUserId,
  );
  assert.equal(result.lines[0].costPerUnit, '22.50');
  assert.equal(result.lines[0].sellingPriceSnapshot, '10.00', 'selling-price snapshot behavior is completely untouched by this round');

  const [receiptRow] = await dataSource.query(
    `SELECT quantity, cost_per_unit_snapshot FROM inventory.stock_ledger WHERE movement_type = 'receipt' AND source_document_line_id = $1`,
    [result.lines[0].id],
  );
  assert.equal(Number(receiptRow.quantity), 12);
  assert.equal(receiptRow.cost_per_unit_snapshot, null, 'the receipt row itself is untouched by this change -- the snapshot column is populated only for requisition issue rows, per the approved scope');
});

// ===========================================================================
// 11. Existing Return quantity/condition/approval/stock-movement behavior
// is unchanged (good/damaged/lost, multi-lot) -- spot-checked here; the
// full existing suite (return-workflow-phase2/3/4, container-only) was
// also re-run in full as part of this round's own regression pass.
// ===========================================================================

test('existing Return condition handling (damaged) is unaffected by the cost-snapshot change', { skip: SKIP }, async () => {
  const item = await createItem();
  await receiveLot(item.id, 10, 33);
  const { requisitionLineId } = await issueQuantity(item.id, 4);

  const created = await returnsService.createReturn(
    { lines: [{ requisitionLineId, quantity: 2, condition: 'damaged', remark: 'cost-snapshot regression check' }] } as never,
    FK.adminUserId,
  );
  await returnsService.approveReturn(created!.return.id, delegateUserId);

  const [damagedRow] = await dataSource.query(
    `SELECT quantity, status FROM inventory.damaged_items WHERE return_line_id = $1`,
    [created!.lines[0].id],
  );
  assert.equal(Number(damagedRow.quantity), 2, 'existing damaged-condition stock effect is unchanged');
  assert.equal(damagedRow.status, 'damaged');

  const detail = await returnsService.findOne(created!.return.id);
  const allocation = (detail.lines[0].allocations as unknown as { costPerUnitSnapshot: string | null; reversedCost: string | null }[])[0];
  assert.equal(allocation.costPerUnitSnapshot, '33.00', 'cost recovery also works correctly for a damaged-condition return line');
});

// ===========================================================================
// 12. Work Order relationship verification: the full chain is traceable
// through EXISTING relationships, with no new code required.
// ===========================================================================

test('cost snapshots are traceable back to a Work Order through the existing Requisition association, with no new relationship needed', { skip: SKIP }, async () => {
  const [{ id: projectId }] = await dataSource.query(
    `INSERT INTO projects.projects (name, color, created_by) VALUES ('PH5X WO trace project', '#000000', $1) RETURNING id`,
    [FK.adminUserId],
  );
  const [{ id: workOrderId }] = await dataSource.query(
    `INSERT INTO operations.work_orders (project_id, title, type, requested_by, schedule_start, schedule_end, created_by)
     VALUES ($1, 'PH5X WO trace', 'repair', $2, CURRENT_DATE, CURRENT_DATE, $2) RETURNING id`,
    [projectId, FK.adminUserId],
  );

  const item = await createItem();
  await receiveLot(item.id, 10, 44);
  const { requisition, lines } = (await requisitionsService.createRequisition(
    { lines: [{ partId: item.id, quantity: 3 }], workOrderId } as never,
    FK.adminUserId,
  ))!;
  await requisitionsService.approveRequisition(requisition.id, FK.adminUserId);

  // The existing chain: Work Order -> Requisition (via workOrderId) ->
  // Requisition Line -> stock_ledger (via source_document_line_id) ->
  // cost_per_unit_snapshot. No new column or relationship is introduced
  // by this test -- every join below already existed before this round.
  const [traced] = await dataSource.query(
    `SELECT sl.cost_per_unit_snapshot
     FROM operations.work_orders wo
     JOIN inventory.requisitions r ON r.work_order_id = wo.id
     JOIN inventory.requisition_lines rl ON rl.requisition_id = r.id
     JOIN inventory.stock_ledger sl ON sl.source_document_line_id = rl.id
       AND sl.source_document_type = 'requisition' AND sl.movement_type = 'requisition'
     WHERE wo.id = $1`,
    [workOrderId],
  );
  assert.equal(traced.cost_per_unit_snapshot, '44.00', 'the issue cost is fully traceable to its Work Order through existing document relationships alone');

  // Also confirmed via the existing, unmodified RequisitionsService.findOne()
  // enrichment path (issueLotAllocations), which now also carries the cost.
  const detail = await requisitionsService.findOne(requisition.id);
  const issueAllocations = (detail.lines[0] as unknown as { issueLotAllocations: { costPerUnitSnapshot: string | null }[] }).issueLotAllocations;
  assert.equal(issueAllocations[0].costPerUnitSnapshot, '44.00');
});
