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
import { ReturnLine } from './entities/return-line.entity';
import { ReturnLineLotAllocation } from './entities/return-line-lot-allocation.entity';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { StockLedger } from '../stock-ledger/entities/stock-ledger.entity';
import { PermissionsService } from '../../auth/permissions.service';

// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: One-Pass Audit,
// Remediation & Completion"), Sections 1 and 3: exercises the real
// ReturnsService/RequestExpiryService/PermissionsService classes (not
// mocks) against a real scratch database, same established pattern as
// return-workflow-phase3-security.integration.spec.ts. Skips entirely
// unless DB_DATABASE is explicitly set to a non-cirrus_db scratch
// database.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let itemService: InventoryItemService;
let requisitionsService: RequisitionsService;
let returnsService: ReturnsService;
let expiryService: RequestExpiryService;
let permissionsService: PermissionsService;

const FK = {
  brandId: '5741b013-e4df-4a08-89e9-5e11c2d6351b',
  categoryId: '2271a7d1-9bb1-414b-88eb-d548ac5c2406',
  unitId: '483ad8ca-8be1-49dd-87a0-078063f575d8',
  companyId: '053fedf9-3d0d-49aa-b1aa-f7940edf16ca',
  adminUserId: '0a014319-191c-47cf-97a5-a1a173c201b7',
};

let delegateUserId: string;

function uniquePartCode(): string {
  return 'PH4X' + randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase();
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
    entities: [InventoryItem, Requisition, RequisitionLine, Return, ReturnLine, ReturnLineLotAllocation, StockLedger],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
  itemService = new InventoryItemService(dataSource.getRepository(InventoryItem), dataSource);
  expiryService = new RequestExpiryService(dataSource);
  permissionsService = new PermissionsService(dataSource);
  requisitionsService = new RequisitionsService(dataSource, expiryService);
  returnsService = new ReturnsService(dataSource, expiryService, permissionsService);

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

async function createItem(returnPolicy: ReturnPolicy) {
  return itemService.create({
    description: 'Phase4 test item',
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
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'PH4X-TEST') RETURNING id`,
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

async function pendingReservationFor(requisitionLineId: string): Promise<number> {
  const [{ v }] = await dataSource.query(
    `SELECT COALESCE(SUM(rtl.quantity),0)::text AS v FROM inventory.return_lines rtl
     JOIN inventory.returns rt ON rt.id = rtl.return_id
     WHERE rtl.requisition_line_id = $1 AND rt.status = 'pending'`,
    [requisitionLineId],
  );
  return Number(v);
}

// ===========================================================================
// Section 1: Lock ordering and concurrency across every mutating path
// ===========================================================================

test('concurrent edit and approve of the same Return serialize to one consistent outcome', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 10, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 3 }] } as never, FK.adminUserId);

  const results = await Promise.allSettled([
    returnsService.editReturn(created!.return.id, { lines: [{ requisitionLineId, quantity: 5 }] } as never, FK.adminUserId),
    returnsService.approveReturn(created!.return.id, delegateUserId),
  ]);

  // Both outcomes are legitimate (edit-then-approve or approve-then-
  // edit-rejected) -- what must never happen is a corrupted mix: an
  // approved Return whose stock effect does not match any single
  // quantity it ever actually held.
  const finalDetail = await returnsService.findOne(created!.return.id);
  const settledQuantity = Number(finalDetail.lines[0].quantity);
  assert.ok([3, 5].includes(settledQuantity), `final line quantity ${settledQuantity} must be a real, committed value (3 or 5), not a corrupted mix`);

  if (finalDetail.status === 'approved') {
    const [{ v: ledgerCredit }] = await dataSource.query(
      `SELECT COALESCE(SUM(quantity),0)::text AS v FROM inventory.stock_ledger
       WHERE source_document_type = 'return' AND source_document_id = $1`,
      [created!.return.id],
    );
    assert.equal(Number(ledgerCredit), settledQuantity, 'stock ledger credit must match whichever quantity actually settled, not a stale pre-edit or pre-approve value');
  }

  const rejectedCount = results.filter((r) => r.status === 'rejected').length;
  assert.ok(rejectedCount <= 1, 'at most one side of this race may be rejected as a stale/no-longer-pending operation');
});

test('concurrent edit and cancel of the same Return never corrupt the final record', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 10, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 3 }] } as never, FK.adminUserId);

  await Promise.allSettled([
    returnsService.editReturn(created!.return.id, { lines: [{ requisitionLineId, quantity: 7 }] } as never, FK.adminUserId),
    returnsService.cancelReturn(created!.return.id, FK.adminUserId),
  ]);

  const finalDetail = await returnsService.findOne(created!.return.id);
  assert.ok(['pending', 'cancelled'].includes(finalDetail.status));
  // Whichever quantity is on record, it must be a real committed value,
  // and if cancelled, capacity must be fully released regardless of
  // which edit quantity was in effect at the moment of cancellation.
  if (finalDetail.status === 'cancelled') {
    assert.equal(await pendingReservationFor(requisitionLineId), 0, 'a cancelled Return must not continue reserving any quantity');
  }
});

test('concurrent edit (reducing quantity) and a new create against the same freed capacity serialize correctly', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 10, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 8 }] } as never, FK.adminUserId);

  // Concurrently: reduce the existing Return from 8 to 2 (freeing 6), and
  // attempt a brand-new Return for 6 against the same line -- only
  // guaranteed to fit once the reduction has actually committed.
  const results = await Promise.allSettled([
    returnsService.editReturn(created!.return.id, { lines: [{ requisitionLineId, quantity: 2 }] } as never, FK.adminUserId),
    returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 6 }] } as never, FK.adminUserId),
  ]);

  const totalPending = await pendingReservationFor(requisitionLineId);
  assert.ok(totalPending <= 10, `total pending reservation ${totalPending} must never exceed the actual issued quantity of 10`);
  // If the create raced ahead of the edit (saw the old 8 still in place,
  // leaving only 2 free), it correctly fails -- not a defect, the
  // opposite would be the defect (over-reservation).
  const createFailed = results[1].status === 'rejected';
  if (createFailed) {
    assert.equal(totalPending, 2, 'if the concurrent create was rejected, only the reduced-edit reservation should remain');
  } else {
    assert.equal(totalPending, 8, 'if the concurrent create succeeded, the reduced edit (2) plus the new return (6) must sum exactly to 8');
  }
});

test('a shared source Requisition Line is locked consistently across two different Returns (multi-line, cross-Return)', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 10, FK.adminUserId);
  const first = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 4 }] } as never, FK.adminUserId);
  const second = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 4 }] } as never, FK.adminUserId);

  // Both pending Returns reference the same source line (8 of 10
  // reserved). Concurrently edit the first up to 6 (would make 10 total,
  // exactly at capacity) while approving the second -- both touch the
  // same requisition_lines row and must serialize without over-return.
  await Promise.allSettled([
    returnsService.editReturn(first!.return.id, { lines: [{ requisitionLineId, quantity: 6 }] } as never, FK.adminUserId),
    returnsService.approveReturn(second!.return.id, delegateUserId),
  ]);

  const [{ v: approvedTotal }] = await dataSource.query(
    `SELECT COALESCE(SUM(rtl.quantity),0)::text AS v FROM inventory.return_lines rtl
     JOIN inventory.returns rt ON rt.id = rtl.return_id
     WHERE rtl.requisition_line_id = $1 AND rt.status = 'approved'`,
    [requisitionLineId],
  );
  const pendingTotal = await pendingReservationFor(requisitionLineId);
  assert.ok(Number(approvedTotal) + pendingTotal <= 10, `approved (${approvedTotal}) + pending (${pendingTotal}) must never exceed the actual issued quantity of 10`);
});

test('repeated concurrent edit/approve cycles across many iterations produce no deadlocks, over-return, or lost reservations', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 1000, FK.adminUserId);

  for (let i = 0; i < 15; i++) {
    const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 5 }] } as never, FK.adminUserId);
    const outcomes = await Promise.allSettled([
      returnsService.editReturn(created!.return.id, { lines: [{ requisitionLineId, quantity: 5 + (i % 3) }] } as never, FK.adminUserId),
      returnsService.approveReturn(created!.return.id, delegateUserId),
    ]);
    for (const outcome of outcomes) {
      if (outcome.status === 'rejected') {
        const message = String((outcome.reason as Error)?.message ?? outcome.reason);
        assert.ok(!/deadlock/i.test(message), `iteration ${i}: a deadlock occurred (${message})`);
      }
    }
  }

  const [{ v: approvedTotal }] = await dataSource.query(
    `SELECT COALESCE(SUM(rtl.quantity),0)::text AS v FROM inventory.return_lines rtl
     JOIN inventory.returns rt ON rt.id = rtl.return_id
     WHERE rtl.requisition_line_id = $1 AND rt.status = 'approved'`,
    [requisitionLineId],
  );
  const pendingTotal = await pendingReservationFor(requisitionLineId);
  assert.ok(Number(approvedTotal) + pendingTotal <= 1000, `approved (${approvedTotal}) + pending (${pendingTotal}) must never exceed actual issued (1000) across 15 concurrent edit/approve iterations`);
});

// ===========================================================================
// Section 3: Expiry correctness
// ===========================================================================

test('a pending Return not yet past its expiry is left untouched by expireStaleRequests()', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2 }] } as never, FK.adminUserId);

  await expiryService.expireStaleRequests();

  const [{ status }] = await dataSource.query(`SELECT status FROM inventory.returns WHERE id = $1`, [created!.return.id]);
  assert.equal(status, 'pending', 'a Return well within its expiry window must remain pending');
});

test('a Return past its expiry is flipped to expired, with reviewed_at set and reviewed_by left null', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2 }] } as never, FK.adminUserId);
  await dataSource.query(`UPDATE inventory.returns SET expires_at = now() - interval '1 hour' WHERE id = $1`, [created!.return.id]);

  await expiryService.expireStaleRequests();

  const [row] = await dataSource.query(`SELECT status, reviewed_by, reviewed_at FROM inventory.returns WHERE id = $1`, [created!.return.id]);
  assert.equal(row.status, 'expired');
  assert.equal(row.reviewed_by, null, 'an automatic expiry must never be attributed to a human reviewer');
  assert.ok(row.reviewed_at !== null, 'an automatic expiry must record when it was detected/applied, for audit purposes');
});

test('repeated execution of expireStaleRequests() is idempotent and does not disturb an already-expired row', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2 }] } as never, FK.adminUserId);
  await dataSource.query(`UPDATE inventory.returns SET expires_at = now() - interval '1 hour' WHERE id = $1`, [created!.return.id]);

  await expiryService.expireStaleRequests();
  const [first] = await dataSource.query(`SELECT reviewed_at FROM inventory.returns WHERE id = $1`, [created!.return.id]);

  await new Promise((resolve) => setTimeout(resolve, 20));
  await expiryService.expireStaleRequests();
  const [second] = await dataSource.query(`SELECT status, reviewed_at FROM inventory.returns WHERE id = $1`, [created!.return.id]);

  assert.equal(second.status, 'expired');
  assert.deepEqual(second.reviewed_at, first.reviewed_at, 'a second expiry sweep must not touch a row that is no longer pending');
});

test('concurrent expiry and approval resolve to exactly one, non-corrupted outcome', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2 }] } as never, FK.adminUserId);
  await dataSource.query(`UPDATE inventory.returns SET expires_at = now() - interval '1 hour' WHERE id = $1`, [created!.return.id]);

  const results = await Promise.allSettled([
    expiryService.expireStaleRequests(),
    returnsService.approveReturn(created!.return.id, delegateUserId),
  ]);

  const [row] = await dataSource.query(`SELECT status FROM inventory.returns WHERE id = $1`, [created!.return.id]);
  // The Return was already overdue before either operation started, so
  // approval must never win this race -- it must either see the expiry
  // (approveReturn() calls expireStaleRequests() itself first) or be
  // rejected by its own post-lock status re-check.
  assert.equal(row.status, 'expired', 'an already-overdue Return must end up expired, never approved, regardless of race timing');
  const approveOutcome = results[1];
  assert.equal(approveOutcome.status, 'rejected', 'approveReturn() must reject an already-expired Return rather than silently approving it');
});

test('concurrent expiry and edit resolve to exactly one, non-corrupted outcome', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2 }] } as never, FK.adminUserId);
  await dataSource.query(`UPDATE inventory.returns SET expires_at = now() - interval '1 hour' WHERE id = $1`, [created!.return.id]);

  const results = await Promise.allSettled([
    expiryService.expireStaleRequests(),
    returnsService.editReturn(created!.return.id, { lines: [{ requisitionLineId, quantity: 3 }] } as never, FK.adminUserId),
  ]);

  const [row] = await dataSource.query(`SELECT status FROM inventory.returns WHERE id = $1`, [created!.return.id]);
  assert.equal(row.status, 'expired', 'an already-overdue Return must end up expired, never silently re-pended by an edit');
  const editOutcome = results[1];
  assert.equal(editOutcome.status, 'rejected', 'editReturn() must reject an already-expired Return rather than silently editing it');
});

// ===========================================================================
// Probe: does editReturn() correctly preserve delegate authorization?
// ===========================================================================

test('PROBE: a delegate who created a Return can still edit it afterward', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 10, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 3 }] } as never, delegateUserId);
  assert.equal(created!.return.returnedBy, delegateUserId);

  // Re-inserting the SAME line the delegate already legitimately
  // created it with -- this should not be blocked by the ownership
  // trigger, since delegateUserId is not the owner of requisitionLineId
  // (FK.adminUserId is) and the delegate-authorized GUC is only ever set
  // by createReturn(), never by editReturn().
  await returnsService.editReturn(created!.return.id, { lines: [{ requisitionLineId, quantity: 5 }] } as never, delegateUserId);

  const detail = await returnsService.findOne(created!.return.id);
  assert.equal(detail.lines[0].quantity, '5.000');
});

test('expiry releases reserved capacity immediately -- a fresh Return for the freed amount succeeds right after', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.FULL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 5 }] } as never, FK.adminUserId);
  await dataSource.query(`UPDATE inventory.returns SET expires_at = now() - interval '1 hour' WHERE id = $1`, [created!.return.id]);

  assert.equal(await pendingReservationFor(requisitionLineId), 5, 'before expiry, the full-policy slot is still held');
  await expiryService.expireStaleRequests();
  assert.equal(await pendingReservationFor(requisitionLineId), 0, 'after expiry, the slot must be released immediately');

  const second = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 5 }] } as never, FK.adminUserId);
  assert.ok(second?.return.id, 'the freed full-policy slot must be immediately usable by a new Return');
});
