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

// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2 Finalization &
// Integration"), Sections 1 and 2: exercises the real
// ReturnsService/RequisitionsService/PermissionsService classes (not
// mocks) against a real scratch database, same established pattern as
// return-workflow-phase2.integration.spec.ts. Skips entirely unless
// DB_DATABASE is explicitly set to a non-cirrus_db scratch database.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let itemService: InventoryItemService;
let requisitionsService: RequisitionsService;
let returnsService: ReturnsService;
let permissionsService: PermissionsService;

const FK = {
  brandId: '5741b013-e4df-4a08-89e9-5e11c2d6351b',
  categoryId: '2271a7d1-9bb1-414b-88eb-d548ac5c2406',
  unitId: '483ad8ca-8be1-49dd-87a0-078063f575d8',
  companyId: '053fedf9-3d0d-49aa-b1aa-f7940edf16ca',
  adminUserId: '0a014319-191c-47cf-97a5-a1a173c201b7',
};

// Real seeded Admin user distinct from FK.adminUserId -- holds
// returns.create AND returns.approve (confirmed live, same reasoning as
// return-workflow-phase2.integration.spec.ts's own before()).
let delegateUserId: string;
// Throwaway Staff-tier user (returns.create only, not returns.approve).
let staffOnlyUserId: string;
// Real seeded Technician -- neither returns.create nor returns.approve.
let noPermissionUserId: string;

function uniquePartCode(): string {
  return 'PH3X' + randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase();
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
  const requestExpiryService = new RequestExpiryService(dataSource);
  permissionsService = new PermissionsService(dataSource);
  requisitionsService = new RequisitionsService(dataSource, requestExpiryService);
  returnsService = new ReturnsService(dataSource, requestExpiryService, permissionsService);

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
    `INSERT INTO core.users (name, company_id) VALUES ('PH3X Staff-only test user', $1) RETURNING id`,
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
    description: 'Phase3 test item',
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
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'PH3X-TEST') RETURNING id`,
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

// ===========================================================================
// Section 1: Delegate creation security
// ===========================================================================

test('owner can create a Return for their own Requisition with no permission check', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const result = await returnsService.createReturn(
    { lines: [{ requisitionLineId, quantity: 2 }] } as never,
    FK.adminUserId,
  );
  assert.ok(result?.return.id);
});

test('a user with neither ownership nor returns.create is rejected', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  await assert.rejects(
    () => returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 1 }] } as never, noPermissionUserId),
    /PERMISSION_DENIED|Forbidden|does not have permission/i,
  );
});

test('a delegate holding returns.create can create a Return for someone else\'s Requisition', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const result = await returnsService.createReturn(
    { lines: [{ requisitionLineId, quantity: 2 }] } as never,
    staffOnlyUserId,
  );
  assert.ok(result?.return.id);
  assert.equal(result.return.returnedBy, staffOnlyUserId);
});

// claude_prompt.txt Section 1: "Add tests that demonstrate... the
// specific Custom GUC bypass scenario." This test deliberately does NOT
// go through ReturnsService.createReturn() -- it proves the documented
// limitation directly: any session holding the application's own DB
// credentials can set app.return_delegate_authorized itself and insert a
// return_lines row for someone else's requisition line without ever
// calling PermissionsService.assertPermission(). This is the real,
// confirmed finding behind Section 1's conclusion that the GUC is NOT a
// security boundary -- not a theoretical claim.
test('SECURITY LIMITATION: a raw SQL session can set the delegate GUC itself and bypass assertPermission() entirely', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);

  // noPermissionUserId holds neither ownership of this requisition line
  // nor returns.create -- confirmed rejected by the service above. Yet a
  // raw SQL session (using the exact same DB role/credentials this
  // application itself connects with) can manufacture a "returned_by"
  // header for them and insert a line for someone else's requisition line,
  // purely by setting the same session flag the service sets, with zero
  // call into PermissionsService.
  await assert.doesNotReject(async () => {
    await dataSource.transaction(async (manager) => {
      const [{ id: returnId }] = await manager.query(
        `INSERT INTO inventory.returns (returned_by, status, expires_at) VALUES ($1, 'pending', now() + interval '1 day') RETURNING id`,
        [noPermissionUserId],
      );
      await manager.query(`SET LOCAL app.return_delegate_authorized = 'true'`);
      await manager.query(
        `INSERT INTO inventory.return_lines (return_id, requisition_line_id, quantity) VALUES ($1, $2, 1)`,
        [returnId, requisitionLineId],
      );
    });
  }, 'Expected the raw-SQL bypass to succeed, demonstrating the GUC is not a real authorization boundary');
});

// ===========================================================================
// Section 1: Approval authorization (re-confirmed alongside the above)
// ===========================================================================

test('approval requires returns.approve; a holder of only returns.create cannot approve', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2 }] } as never, FK.adminUserId);
  await assert.rejects(
    () => returnsService.approveReturn(created!.return.id, staffOnlyUserId),
    /PERMISSION_DENIED|Forbidden|does not have permission/i,
  );
});

test('a Return cannot be approved by the same user who created it', { skip: SKIP }, async () => {
  // Created via delegateUserId (not the Requisition owner, FK.adminUserId)
  // so that the creator, delegateUserId, is someone who *does* hold
  // returns.approve -- otherwise the permission check would short-circuit
  // before ever reaching the self-approval check, which is not what this
  // test is isolating.
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2 }] } as never, delegateUserId);
  await assert.rejects(
    () => returnsService.approveReturn(created!.return.id, delegateUserId),
    /cannot be approved by the same user/i,
  );
});

// ===========================================================================
// Section 2: Pending Return editing
// ===========================================================================

test('creator can edit the quantity of their own pending Return', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 10, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 3 }] } as never, FK.adminUserId);
  const edited = await returnsService.editReturn(
    created!.return.id,
    { lines: [{ requisitionLineId, quantity: 6 }] } as never,
    FK.adminUserId,
  );
  assert.equal(edited.lines.length, 1);
  assert.equal(edited.lines[0].quantity, '6.000');
});

test('creator can edit multiple lines of their own pending Return', { skip: SKIP }, async () => {
  const a = await issueItem(ReturnPolicy.PARTIAL, 10, FK.adminUserId);
  const b = await issueItem(ReturnPolicy.PARTIAL, 10, FK.adminUserId);
  const created = await returnsService.createReturn(
    { lines: [{ requisitionLineId: a.requisitionLineId, quantity: 2 }, { requisitionLineId: b.requisitionLineId, quantity: 2 }] } as never,
    FK.adminUserId,
  );
  const edited = await returnsService.editReturn(
    created!.return.id,
    { lines: [{ requisitionLineId: a.requisitionLineId, quantity: 4 }, { requisitionLineId: b.requisitionLineId, quantity: 5 }] } as never,
    FK.adminUserId,
  );
  assert.equal(edited.lines.length, 2);
  const total = edited.lines.reduce((sum, l) => sum + Number(l.quantity), 0);
  assert.equal(total, 9);
});

test('editing to change which source Requisition Line a line points to revalidates capacity on the new line', { skip: SKIP }, async () => {
  const a = await issueItem(ReturnPolicy.PARTIAL, 10, FK.adminUserId);
  const b = await issueItem(ReturnPolicy.PARTIAL, 3, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId: a.requisitionLineId, quantity: 2 }] } as never, FK.adminUserId);

  // Moving to line b, within its 3-unit capacity, succeeds.
  const edited = await returnsService.editReturn(
    created!.return.id,
    { lines: [{ requisitionLineId: b.requisitionLineId, quantity: 3 }] } as never,
    FK.adminUserId,
  );
  assert.equal(edited.lines[0].requisitionLineId, b.requisitionLineId);

  // Line a's reservation was released by the edit -- a fresh Return
  // against it for its full 10 now succeeds (would have been blocked by
  // the still-pending original 2 units otherwise, since a's policy is
  // partial and 2 + 10 > 10 would have exceeded capacity).
  const freed = await returnsService.createReturn({ lines: [{ requisitionLineId: a.requisitionLineId, quantity: 10 }] } as never, FK.adminUserId);
  assert.ok(freed?.return.id);
});

test('editing to exceed available capacity is rejected and leaves the original reservation intact', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 3 }] } as never, FK.adminUserId);

  await assert.rejects(
    () => returnsService.editReturn(created!.return.id, { lines: [{ requisitionLineId, quantity: 50 }] } as never, FK.adminUserId),
  );

  const detail = await returnsService.findOne(created!.return.id);
  assert.equal(detail.lines[0].quantity, '3.000', 'original reservation must remain intact after a rejected edit');
});

test('a user cannot edit another user\'s pending Return', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2 }] } as never, FK.adminUserId);
  await assert.rejects(
    () => returnsService.editReturn(created!.return.id, { lines: [{ requisitionLineId, quantity: 3 }] } as never, delegateUserId),
    /Only the creator/i,
  );
});

test('an approved Return cannot be edited', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2 }] } as never, FK.adminUserId);
  await returnsService.approveReturn(created!.return.id, delegateUserId);
  await assert.rejects(
    () => returnsService.editReturn(created!.return.id, { lines: [{ requisitionLineId, quantity: 1 }] } as never, FK.adminUserId),
    /Only a pending return can be edited/i,
  );
});

// ===========================================================================
// Section 2: Withdrawal / cancellation
// ===========================================================================

test('creator can withdraw their own pending Return and its reservation is released immediately', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.FULL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 5 }] } as never, FK.adminUserId);

  // While pending, 'full' policy's single slot is held -- a second
  // attempt against the same line is rejected.
  await assert.rejects(
    () => returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 5 }] } as never, FK.adminUserId),
  );

  const cancelled = await returnsService.cancelReturn(created!.return.id, FK.adminUserId);
  assert.equal(cancelled.status, 'cancelled');

  // Slot is immediately free again.
  const second = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 5 }] } as never, FK.adminUserId);
  assert.ok(second?.return.id);
});

test('a user cannot cancel another user\'s pending Return', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2 }] } as never, FK.adminUserId);
  await assert.rejects(
    () => returnsService.cancelReturn(created!.return.id, delegateUserId),
    /Only the creator/i,
  );
});

test('an approved Return cannot be cancelled', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 5, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 2 }] } as never, FK.adminUserId);
  await returnsService.approveReturn(created!.return.id, delegateUserId);
  await assert.rejects(
    () => returnsService.cancelReturn(created!.return.id, FK.adminUserId),
    /Only a pending return can be cancelled/i,
  );
});

test('container_only: withdrawing a pending Return releases its single slot', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 4, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 1 }] } as never, FK.adminUserId);
  await assert.rejects(
    () => returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 1 }] } as never, FK.adminUserId),
  );
  await returnsService.cancelReturn(created!.return.id, FK.adminUserId);
  const second = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 1 }] } as never, FK.adminUserId);
  assert.ok(second?.return.id);
});

// ===========================================================================
// Section 2: Concurrency
// ===========================================================================

test('concurrent edit and Return creation against the same source line serialize without exceeding capacity', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 10, FK.adminUserId);
  const created = await returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 4 }] } as never, FK.adminUserId);

  // Concurrently: edit the existing Return up to 6, and attempt a second,
  // new Return for 6 against the same line (4 or 6 + 6 both exceed 10
  // depending on ordering) -- exactly one of the two must succeed, since
  // locking is on the Return header + the shared requisition_lines row.
  const results = await Promise.allSettled([
    returnsService.editReturn(created!.return.id, { lines: [{ requisitionLineId, quantity: 6 }] } as never, FK.adminUserId),
    returnsService.createReturn({ lines: [{ requisitionLineId, quantity: 6 }] } as never, FK.adminUserId),
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1, 'exactly one of the concurrent edit/create must succeed');
  assert.equal(rejected.length, 1);

  const [{ v: totalPending }] = await dataSource.query(
    `SELECT COALESCE(SUM(rtl.quantity),0)::text AS v FROM inventory.return_lines rtl
     JOIN inventory.returns rt ON rt.id = rtl.return_id
     WHERE rtl.requisition_line_id = $1 AND rt.status = 'pending'`,
    [requisitionLineId],
  );
  assert.ok(Number(totalPending) <= 10, `total pending reservation ${totalPending} must not exceed actual issued quantity`);
});
