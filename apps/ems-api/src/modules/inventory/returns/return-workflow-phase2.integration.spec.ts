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
import { ReturnLineLotAllocation } from './entities/return-line-lot-allocation.entity';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { DamagedItemsService } from '../damaged-items/damaged-items.service';
import { DamagedItem, DamagedItemStatus } from '../damaged-items/entities/damaged-item.entity';
import { DamagedItemStatusHistory } from '../damaged-items/entities/damaged-item-status-history.entity';
import { StockLedger } from '../stock-ledger/entities/stock-ledger.entity';
import { PermissionsService } from '../../auth/permissions.service';

// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: Return Workflow
// Implementation"), Section 9: exercises the real
// InventoryItemService/RequisitionsService/ReturnsService/
// DamagedItemsService/PermissionsService classes (not mocks) end-to-end
// against a real scratch database created from the current schema dump
// and brought up to the exact current migration state (including this
// round's own 1796195000000-ReturnWorkflowPhase2.ts), same established
// pattern as container-only-return-policy.integration.spec.ts. Skips
// entirely (no connection attempted) unless DB_DATABASE is explicitly set
// to a non-cirrus_db scratch database.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let itemService: InventoryItemService;
let requisitionsService: RequisitionsService;
let returnsService: ReturnsService;
let damagedItemsService: DamagedItemsService;
let permissionsService: PermissionsService;

// Same real seeded FK targets as container-only-return-policy.integration.spec.ts.
const FK = {
  brandId: '5741b013-e4df-4a08-89e9-5e11c2d6351b',
  categoryId: '2271a7d1-9bb1-414b-88eb-d548ac5c2406',
  unitId: '483ad8ca-8be1-49dd-87a0-078063f575d8',
  companyId: '053fedf9-3d0d-49aa-b1aa-f7940edf16ca',
  adminUserId: '0a014319-191c-47cf-97a5-a1a173c201b7',
};

// A second, real Owner-tier user to use as a 'returns.create'-holding
// delegate who is NOT the requisition owner. A real seeded user already
// holding the Owner role (confirmed live before writing this test) --
// reused only as a distinct, already-authorized actor id, not created or
// modified by this file.
let delegateUserId: string;
// A throwaway Staff-tier test user (returns.create but not
// returns.approve) created in before() and never written to outside this
// scratch database.
let staffOnlyUserId: string;
// A real seeded Technician user -- holds neither returns.create nor
// returns.approve -- reused as the "no permission at all" actor.
let noPermissionUserId: string;

function uniquePartCode(): string {
  return 'PH2X' + randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase();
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
    entities: [InventoryItem, Requisition, RequisitionLine, Return, ReturnLine, ReturnLineLotAllocation, DamagedItem, DamagedItemStatusHistory, StockLedger],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
  itemService = new InventoryItemService(dataSource.getRepository(InventoryItem), dataSource);
  const requestExpiryService = new RequestExpiryService(dataSource);
  permissionsService = new PermissionsService(dataSource);
  requisitionsService = new RequisitionsService(dataSource, requestExpiryService);
  returnsService = new ReturnsService(dataSource, requestExpiryService, permissionsService);
  damagedItemsService = new DamagedItemsService(dataSource);

  // Confirmed live against this scratch DB (not assumed from the
  // permission migration's own role-name list): 'Manager'/'Owner'/'Staff'
  // all exist as real rows in core.roles, but this dump's seed DATA
  // happens to assign zero users to Manager or Owner -- only one user
  // holds 'Admin' (which also grants returns.approve per this round's
  // migration). FK.adminUserId itself (despite its constant name, a
  // pre-existing convention from the container-only spec this file
  // reuses) actually holds the real seeded 'Sales Marketing' role, not
  // Admin -- it needs no returns.* permission for the OWNER-of-their-own
  // requisition path this file mostly exercises, but it cannot serve as
  // an approver. The one real seeded Admin user fills that role here.
  const [adminRow] = await dataSource.query(
    `SELECT u.id FROM core.users u JOIN core.user_roles ur ON ur.user_id = u.id
     JOIN core.roles r ON r.id = ur.role_id WHERE r.name = 'Admin' AND u.id <> $1 LIMIT 1`,
    [FK.adminUserId],
  );
  delegateUserId = adminRow?.id;
  assert.ok(delegateUserId, 'Expected a seeded Admin user distinct from FK.adminUserId');

  const [techRow] = await dataSource.query(
    `SELECT u.id FROM core.users u JOIN core.user_roles ur ON ur.user_id = u.id
     JOIN core.roles r ON r.id = ur.role_id WHERE r.name = 'Technician' LIMIT 1`,
  );
  noPermissionUserId = techRow?.id;
  assert.ok(noPermissionUserId, 'Expected a seeded Technician user');

  const [{ id: newUserId }] = await dataSource.query(
    `INSERT INTO core.users (name, company_id) VALUES ('PH2X Staff-only test user', $1) RETURNING id`,
    [FK.companyId],
  );
  staffOnlyUserId = newUserId;
  const [{ id: staffRoleId }] = await dataSource.query(`SELECT id FROM core.roles WHERE name = 'Staff'`);
  await dataSource.query(`INSERT INTO core.user_roles (user_id, role_id) VALUES ($1, $2)`, [staffOnlyUserId, staffRoleId]);
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

async function createItem(returnPolicy: ReturnPolicy) {
  return itemService.create({
    description: 'Phase2 test item',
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

async function stockUp(partId: string, quantity: number): Promise<string> {
  const [lotRow] = await dataSource.query(
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'PH2X-TEST') RETURNING id`,
    [FK.adminUserId],
  );
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, $3, 1, 1)`,
    [lotRow.id, partId, quantity],
  );
  return lotRow.id;
}

async function issueItem(returnPolicy: ReturnPolicy, quantity: number, requestedBy: string = FK.adminUserId) {
  const item = await createItem(returnPolicy);
  await stockUp(item.id, quantity + 100);
  const { requisition, lines } = (await requisitionsService.createRequisition(
    { lines: [{ partId: item.id, quantity }] } as never,
    requestedBy,
  ))!;
  await requisitionsService.approveRequisition(requisition.id, FK.adminUserId);
  return { item, requisitionLineId: lines[0].id };
}

// --- 1. Actual issued quantity derived from Stock Ledger, not rl.quantity ---
test('actual issued quantity is derived from stock_ledger, not the requested quantity', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5);
  const beforeRows = await dataSource.query(
    `SELECT COALESCE(SUM(-quantity),0)::text AS v FROM inventory.stock_ledger
     WHERE source_document_type='requisition' AND movement_type='requisition' AND source_document_line_id=$1`,
    [requisitionLineId],
  );
  assert.equal(beforeRows[0].v, '5.000');

  // Simulate an extra ledger issue row against the same source line --
  // proves the computation sums stock_ledger rows (now totalling 7), not
  // a fixed read of requisition_lines.quantity (still 5).
  const [lotRow] = await dataSource.query(`SELECT lot_id FROM inventory.stock_ledger WHERE source_document_line_id = $1 LIMIT 1`, [requisitionLineId]);
  const item = await dataSource.query(`SELECT part_id FROM inventory.requisition_lines WHERE id = $1`, [requisitionLineId]);
  await dataSource.query(
    `INSERT INTO inventory.stock_ledger (part_id, lot_id, movement_type, quantity, source_document_type, source_document_id, source_document_line_id, actor)
     VALUES ($1, $2, 'requisition', -2, 'requisition', gen_random_uuid(), $3, $4)`,
    [item[0].part_id, lotRow.lot_id, requisitionLineId, FK.adminUserId],
  );

  const detail = await requisitionsService.findOne((await dataSource.query(`SELECT requisition_id FROM inventory.requisition_lines WHERE id = $1`, [requisitionLineId]))[0].requisition_id);
  const line = detail.lines.find((l) => l.id === requisitionLineId)!;
  assert.equal(line.returnEligibility.actualIssuedQuantity, '7.000');
  assert.notEqual(line.returnEligibility.actualIssuedQuantity, line.quantity);
});

// --- 2/4. FIFO allocation across multiple lots; returns spanning multiple lots ---
test('FIFO allocation spans multiple original issue lots in issue order', { skip: SKIP }, async () => {
  const item = await createItem(ReturnPolicy.PARTIAL);
  // Two lots, 3 then 4 -- requisition of 6 reserves 3 from the first lot
  // (received first) and 3 from the second, by the existing fifo_reserve.
  await stockUp(item.id, 3);
  await stockUp(item.id, 4);
  const { requisition, lines } = (await requisitionsService.createRequisition({ lines: [{ partId: item.id, quantity: 6 }] } as never, FK.adminUserId))!;
  await requisitionsService.approveRequisition(requisition.id, FK.adminUserId);
  const requisitionLineId = lines[0].id;

  const ledgerRows = await dataSource.query(
    `SELECT id, lot_id FROM inventory.stock_ledger WHERE source_document_line_id = $1 ORDER BY created_at ASC, id ASC`,
    [requisitionLineId],
  );
  assert.equal(ledgerRows.length, 2, 'expected the issue to have split across 2 lots');

  const created = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 6, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  await returnsService.approveReturn(created.return.id, delegateUserId);

  const allocations = await dataSource.getRepository(ReturnLineLotAllocation).find({ where: { returnLineId: created.lines[0].id }, order: { createdAt: 'ASC' } });
  assert.equal(allocations.length, 2, 'the return should have split across both original issue lots');
  assert.equal(allocations[0].sourceIssueLedgerId, ledgerRows[0].id);
  assert.equal(allocations[1].sourceIssueLedgerId, ledgerRows[1].id);
  assert.equal(Number(allocations[0].quantity), 3);
  assert.equal(Number(allocations[1].quantity), 3);
});

// --- 3. Partial allocation within one lot ---
test('a partial return within a single lot leaves remaining allocatable quantity on that lot', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 10);
  const created = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 4, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  await returnsService.approveReturn(created.return.id, delegateUserId);

  const requisition = await dataSource.getRepository(RequisitionLine).findOne({ where: { id: requisitionLineId } });
  const detail = await requisitionsService.findOne(requisition!.requisitionId);
  const line = detail.lines.find((l) => l.id === requisitionLineId)!;
  assert.equal(line.issueLotAllocations.length, 1);
  assert.equal(line.issueLotAllocations[0].allocatedQuantity, '4.000');
  assert.equal(line.issueLotAllocations[0].remainingAllocatableQuantity, '6.000');
});

// --- 5. Multiple return transactions against the same requisition line ---
test('multiple approved returns against the same source line accumulate correctly', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 10);
  const first = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 3, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  await returnsService.approveReturn(first.return.id, delegateUserId);
  const second = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 4, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  await returnsService.approveReturn(second.return.id, delegateUserId);

  const requisition = await dataSource.getRepository(RequisitionLine).findOne({ where: { id: requisitionLineId } });
  const detail = await requisitionsService.findOne(requisition!.requisitionId);
  const line = detail.lines.find((l) => l.id === requisitionLineId)!;
  assert.equal(line.returnEligibility.approvedReturnedQuantity, '7.000');
  assert.equal(line.returnEligibility.returnableQuantity, '3.000');
  assert.equal(line.returnEligibility.physicalReturnStatus, 'partially_returned');
});

// --- 6. Cumulative allocation limits per original issue lot ---
test('a single original issue lot is never allocated beyond its own issued quantity across multiple returns', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5); // single lot, 5 issued
  const first = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 3, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  await returnsService.approveReturn(first.return.id, delegateUserId);
  const second = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  await returnsService.approveReturn(second.return.id, delegateUserId);

  const [ledgerRow] = await dataSource.query(
    `SELECT id FROM inventory.stock_ledger WHERE source_document_line_id = $1 AND movement_type='requisition' LIMIT 1`,
    [requisitionLineId],
  );
  const [{ total_allocated }] = await dataSource.query(
    `SELECT COALESCE(SUM(quantity),0)::text AS total_allocated FROM inventory.return_line_lot_allocations WHERE source_issue_ledger_id = $1`,
    [ledgerRow.id],
  );
  assert.equal(total_allocated, '5.000');

  // A third return attempting any further quantity must fail -- the lot
  // (and the whole line) is now fully consumed.
  await assert.rejects(() => returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 1, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId));
});

// --- 7. Duplicate requisition line references within one Return ---
test('duplicate source line references within one Return are aggregated, not double-allowed', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5);
  // 2 good + 3 damaged against the SAME source line, same Return -- sums
  // to exactly the issued quantity and must be accepted.
  const created = (await returnsService.createReturn(
    {
      lines: [
        { requisitionLineId, quantity: 2, condition: ReturnLineCondition.GOOD },
        { requisitionLineId, quantity: 3, condition: ReturnLineCondition.DAMAGED, remark: 'cracked housing' },
      ],
    } as never,
    FK.adminUserId,
  ))!;
  await returnsService.approveReturn(created.return.id, delegateUserId);

  const requisition = await dataSource.getRepository(RequisitionLine).findOne({ where: { id: requisitionLineId } });
  const detail = await requisitionsService.findOne(requisition!.requisitionId);
  const line = detail.lines.find((l) => l.id === requisitionLineId)!;
  assert.equal(line.returnEligibility.approvedReturnedQuantity, '5.000');
  assert.equal(line.returnEligibility.physicalReturnStatus, 'fully_returned');

  // Exceeding the sum across duplicate lines in one Return must be rejected.
  const { requisitionLineId: line2 } = await issueItem(ReturnPolicy.PARTIAL, 5);
  await assert.rejects(() =>
    returnsService.createReturn(
      {
        lines: [
          { requisitionLineId: line2, quantity: 3, condition: ReturnLineCondition.GOOD },
          { requisitionLineId: line2, quantity: 3, condition: ReturnLineCondition.DAMAGED, remark: 'dented' },
        ],
      } as never,
      FK.adminUserId,
    ),
  );
});

// --- 8. Pending reservation and release after rejection/expiry ---
test('a pending return reserves capacity, and rejection releases it', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5);
  const pending = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 4, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;

  // A second concurrent pending return for more than the remaining 1 must fail.
  await assert.rejects(() => returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId));

  await returnsService.rejectReturn(pending.return.id, delegateUserId);

  // After rejection, the full 5 is reservable again.
  const afterReject = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 5, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  assert.ok(afterReject.return.id);
});

test('an expired pending return no longer reserves capacity', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5);
  const pending = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 4, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  await dataSource.query(`UPDATE inventory.returns SET expires_at = now() - interval '1 hour' WHERE id = $1`, [pending.return.id]);

  // createReturn() calls expireStaleRequests() first, which should flip
  // the stale pending return to 'expired' and free its reserved capacity.
  const afterExpiry = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 5, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  assert.ok(afterExpiry.return.id);
  const expiredRow = await dataSource.getRepository(Return).findOne({ where: { id: pending.return.id } });
  assert.equal(expiredRow!.status, 'expired');
});

// --- 9. full and container_only policy reservation behavior ---
test('full policy: a pending return reserves the single slot, exact-equality enforced at approval', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.FULL, 5);
  const partial = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 3, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  // A second pending full-policy return against the same line is rejected while one is already pending.
  await assert.rejects(() => returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId));
  // Approving a non-full amount is rejected at approval (exact-equality deferred from creation).
  await assert.rejects(() => returnsService.approveReturn(partial.return.id, delegateUserId));
});

test('full policy: exact full quantity across one or more lines is accepted at approval', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.FULL, 5);
  const full = (await returnsService.createReturn(
    { lines: [{ requisitionLineId, quantity: 2, condition: ReturnLineCondition.GOOD }, { requisitionLineId, quantity: 3, condition: ReturnLineCondition.GOOD }] } as never,
    FK.adminUserId,
  ))!;
  const approved = await returnsService.approveReturn(full.return.id, delegateUserId);
  assert.equal(approved.status, 'approved');
});

test('container_only policy: one reserved/approved slot, partial settlement allowed', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 10);
  const first = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 4, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  await assert.rejects(() => returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 1, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId));
  await returnsService.approveReturn(first.return.id, delegateUserId);
  // Settled -- a further return is rejected even though physically only 4 of 10 came back.
  await assert.rejects(() => returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 1, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId));
});

// --- 10. Concurrent return creation and approval ---
test('concurrent creation against the same source line serializes and rejects over-capacity', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5);
  const results = await Promise.allSettled([
    returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 3, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId),
    returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 3, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId),
  ]);
  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1, 'exactly one of the two concurrent 3-of-5 requests should succeed');
  assert.equal(rejected.length, 1);
});

// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: Return Workflow
// Implementation"): a second pending Return that would push the combined
// pending total over actual issued is already rejected at CREATION time
// (return_lines_validate_capacity, by design -- "reserves quantities for
// valid pending returns"), so two pending Returns can only ever coexist
// when their combined total fits within actual issued. The real
// concurrency risk this test targets is therefore at approval: locking
// must still serialize the two approvals correctly so BOTH succeed
// (since together they exactly use the full issued quantity) without a
// lost update corrupting the final approved total.
test('concurrent approval of two pending returns that together exactly use the full issued quantity both succeed correctly', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5);
  const a = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 3, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  const b = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  const results = await Promise.allSettled([
    returnsService.approveReturn(a.return.id, delegateUserId),
    returnsService.approveReturn(b.return.id, delegateUserId),
  ]);
  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  assert.equal(fulfilled.length, 2, 'both approvals should succeed -- their combined 3+2 does not exceed the 5 issued');

  const requisition = await dataSource.getRepository(RequisitionLine).findOne({ where: { id: requisitionLineId } });
  const detail = await requisitionsService.findOne(requisition!.requisitionId);
  const line = detail.lines.find((l) => l.id === requisitionLineId)!;
  assert.equal(line.returnEligibility.approvedReturnedQuantity, '5.000', 'the lock must prevent a lost update -- the final total must be exactly 3+2, not corrupted by the race');
});

test('the same pending return cannot be double-approved by two concurrent approval requests', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5);
  const created = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 5, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  const results = await Promise.allSettled([
    returnsService.approveReturn(created.return.id, delegateUserId),
    returnsService.approveReturn(created.return.id, delegateUserId),
  ]);
  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  assert.equal(fulfilled.length, 1, 'the row lock on the Return header itself must prevent approving the same pending return twice');
});

// --- 11. Creator self-approval rejection ---
test('a return creator cannot approve their own return', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5);
  const created = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  await assert.rejects(() => returnsService.approveReturn(created.return.id, FK.adminUserId));
});

// --- 12. Unauthorized creation, approval, rejection ---
test('a non-owner without returns.create cannot create a return for someone else\'s requisition', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  await assert.rejects(() => returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 1, condition: ReturnLineCondition.GOOD }] } as never, noPermissionUserId));
});

test('an owner can create a return for their own requisition without any delegate permission', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, noPermissionUserId);
  const created = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 1, condition: ReturnLineCondition.GOOD }] } as never, noPermissionUserId))!;
  assert.ok(created.return.id);
});

test('a delegate holding returns.create can create a return for another user\'s requisition', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const created = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 1, condition: ReturnLineCondition.GOOD }] } as never, staffOnlyUserId))!;
  assert.ok(created.return.id);
});

test('a user without returns.approve cannot approve a return', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5);
  const created = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 1, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  // staffOnlyUserId holds returns.create but not returns.approve.
  await assert.rejects(() => returnsService.approveReturn(created.return.id, staffOnlyUserId));
});

test('a user without returns.approve cannot reject a return', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5);
  const created = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 1, condition: ReturnLineCondition.GOOD }] } as never, FK.adminUserId))!;
  await assert.rejects(() => returnsService.rejectReturn(created.return.id, staffOnlyUserId));
});

// --- 13. Damaged and lost return handling (per-allocation granularity) ---
test('damaged condition creates one damaged_items row per lot allocation, no immediate stock credit', { skip: SKIP }, async () => {
  const item = await createItem(ReturnPolicy.PARTIAL);
  await stockUp(item.id, 3);
  await stockUp(item.id, 4);
  const { requisition, lines } = (await requisitionsService.createRequisition({ lines: [{ partId: item.id, quantity: 6 }] } as never, FK.adminUserId))!;
  await requisitionsService.approveRequisition(requisition.id, FK.adminUserId);
  const requisitionLineId = lines[0].id;

  const created = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 6, condition: ReturnLineCondition.DAMAGED, remark: 'water damage' }] } as never, FK.adminUserId))!;
  await returnsService.approveReturn(created.return.id, delegateUserId);

  const damagedRows = await dataSource.getRepository(DamagedItem).find({ where: { returnLineId: created.lines[0].id } });
  assert.equal(damagedRows.length, 2, 'expected one damaged_items row per lot allocation (split across 2 lots)');
  assert.equal(damagedRows.every((d) => d.status === DamagedItemStatus.DAMAGED), true);

  // Confirm the existing, unmodified DamagedItemsService.markGood() still
  // works correctly per-row against this multi-row-per-line shape.
  const good = await damagedItemsService.markGood(damagedRows[0].id, FK.adminUserId);
  assert.equal(good.status, DamagedItemStatus.GOOD);
  const ledgerCreditCount = await dataSource.query(
    `SELECT COUNT(*)::text AS c FROM inventory.stock_ledger WHERE source_document_line_id = $1 AND movement_type='return'`,
    [created.lines[0].id],
  );
  assert.equal(ledgerCreditCount[0].c, '1', 'markGood() should post exactly one credit for the one row it resolved');
});

test('lost condition never credits stock and never creates a damaged_items row, but still allocates for provenance', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5);
  const created = (await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 5, condition: ReturnLineCondition.LOST }] } as never, FK.adminUserId))!;
  await returnsService.approveReturn(created.return.id, delegateUserId);

  const ledgerCreditCount = await dataSource.query(
    `SELECT COUNT(*)::text AS c FROM inventory.stock_ledger WHERE source_document_line_id = $1 AND movement_type='return'`,
    [created.lines[0].id],
  );
  assert.equal(ledgerCreditCount[0].c, '0');
  const damagedRows = await dataSource.getRepository(DamagedItem).find({ where: { returnLineId: created.lines[0].id } });
  assert.equal(damagedRows.length, 0);
  const allocations = await dataSource.getRepository(ReturnLineLotAllocation).find({ where: { returnLineId: created.lines[0].id } });
  assert.equal(allocations.length, 1, 'lost condition still records its lot allocation for provenance');
});

// --- 14. Historical returns without source lot references ---
test('a return detail read tolerates a legacy return line with zero lot allocations', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5);
  // Simulate a pre-Phase2 historical row: insert directly, bypassing the
  // normal create flow, and never approve it (so Phase B's allocation
  // loop never runs) -- same end state a genuinely old row would have:
  // zero inventory.return_line_lot_allocations rows.
  // issueItem() defaults requestedBy to FK.adminUserId, and this insert's
  // own returned_by is also FK.adminUserId -- requester === returner, so
  // the relaxed ownership trigger passes without needing the delegate
  // trust flag at all.
  const [{ id: legacyReturnId }] = await dataSource.query(
    `INSERT INTO inventory.returns (returned_by, status) VALUES ($1, 'rejected') RETURNING id`,
    [FK.adminUserId],
  );
  await dataSource.query(
    `INSERT INTO inventory.return_lines (return_id, requisition_line_id, quantity) VALUES ($1, $2, 1)`,
    [legacyReturnId, requisitionLineId],
  );

  const detail = await returnsService.findOne(legacyReturnId);
  assert.equal(detail.lines.length, 1);
  assert.deepEqual(detail.lines[0].allocations, []);
});
