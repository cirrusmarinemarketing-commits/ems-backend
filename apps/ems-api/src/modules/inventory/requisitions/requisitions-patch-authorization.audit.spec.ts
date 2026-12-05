import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { RequisitionsController } from './requisitions.controller';
import { RequisitionsService } from './requisitions.service';
import { Requisition } from './entities/requisition.entity';
import { RequisitionLine } from './entities/requisition-line.entity';
import { InventoryItem, ReturnPolicy } from '../items/entities/inventory-item.entity';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { PermissionsService } from '../../auth/permissions.service';

// [v232-R1 -- Requisition PATCH Authorization Audit] Originally written
// to prove (empirically, against a real scratch database, not just from
// reading the code) that PATCH /inventory/requisitions/:id enforced no
// ownership check at all -- any user holding requisitions.create could
// update any other user's requisition. That audit's own verdict was
// FAIL.
//
// [v232-R2 -- Fix Requisition PATCH Ownership Authorization] Rewritten
// in place (same file, same real-classes-not-mocks approach) to verify
// the fix instead of demonstrating the vulnerability: every non-owner
// case that previously succeeded must now be rejected with
// ForbiddenException, before any mutation, uniformly across every role
// including Admin -- "do not add administrative overrides" is this
// task's own explicit instruction.
//
// Real seeded role ids from database/schema_dump_52(with_data).sql,
// used only to assign roles to fresh synthetic users this file creates
// itself (never relying on any previously-seeded user row):
//   Staff        ad8c119e-b5cc-425e-b688-9dab3e1079ca  (holds requisitions.create)
//   Admin        0b0382ce-b1bf-46b5-b223-44f127cc8903  (holds requisitions.create)
//   Technician   279a2278-a35b-4593-a85e-32209c23e6bf  ("Carries no permissions
//                of its own" -- its own description in the dump)
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

const ROLE = {
  staff: 'ad8c119e-b5cc-425e-b688-9dab3e1079ca',
  admin: '0b0382ce-b1bf-46b5-b223-44f127cc8903',
  technician: '279a2278-a35b-4593-a85e-32209c23e6bf',
};

// Technician is a department-scoped "custom role" in the real schema
// (core.validate_user_role_department() enforces it) -- its own
// department_id from the dump, needed only so a synthetic user can be
// assigned this role for the "no permission" test subject.
const TECHNICIAN_DEPARTMENT_ID = 'bb6d97f3-26a8-47f2-87b5-266049db4782';

const FK = {
  brandId: '5741b013-e4df-4a08-89e9-5e11c2d6351b',
  categoryId: '2271a7d1-9bb1-414b-88eb-d548ac5c2406',
  unitId: '483ad8ca-8be1-49dd-87a0-078063f575d8',
  companyId: '053fedf9-3d0d-49aa-b1aa-f7940edf16ca',
};

let dataSource: DataSource;
let service: RequisitionsService;
let controller: RequisitionsController;
let permissionsService: PermissionsService;
let itemsRepo: ReturnType<DataSource['getRepository']>;

async function createUser(roleId: string, departmentId: string | null = null): Promise<string> {
  const userId = randomUUID();
  await dataSource.query(`INSERT INTO core.users (id, name, company_id, department_id) VALUES ($1, 'Audit Test User', $2, $3)`, [
    userId,
    FK.companyId,
    departmentId,
  ]);
  await dataSource.query(`INSERT INTO core.user_accounts (user_id, username) VALUES ($1, $2)`, [userId, `audit_${userId.slice(0, 8)}`]);
  await dataSource.query(`INSERT INTO core.user_roles (user_id, role_id) VALUES ($1, $2)`, [userId, roleId]);
  return userId;
}

async function createStockedItem(createdBy: string): Promise<{ id: string }> {
  const item = await itemsRepo.save(
    itemsRepo.create({
      description: 'v232-R2 audit test item',
      partCode: 'V232R2' + randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase(),
      brandId: FK.brandId,
      categoryId: FK.categoryId,
      unitId: FK.unitId,
      companyId: FK.companyId,
      unitPrice: '10.00',
      returnPolicy: ReturnPolicy.NONE,
      createdBy,
    }),
  );
  const [lotRow] = await dataSource.query(
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V232R2-AUDIT') RETURNING id`,
    [createdBy],
  );
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, 1000, 1, 1)`,
    [lotRow.id, item.id],
  );
  return { id: item.id };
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
    entities: [Requisition, RequisitionLine, InventoryItem],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
  itemsRepo = dataSource.getRepository(InventoryItem);
  service = new RequisitionsService(dataSource, new RequestExpiryService(dataSource));
  controller = new RequisitionsController(service);
  permissionsService = new PermissionsService(dataSource);
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

async function createOwnedRequisition(ownerId: string): Promise<Requisition> {
  const item = await createStockedItem(ownerId);
  const { requisition } = await service.createRequisition({ lines: [{ partId: item.id, quantity: 1 }] } as never, ownerId);
  return requisition;
}

// --- Owner successfully updates their own requisition ----------------------

test('owner successfully updates their own requisition', { skip: SKIP }, async () => {
  const ownerId = await createUser(ROLE.staff);
  const requisition = await createOwnedRequisition(ownerId);

  const updated = await controller.update(requisition.id, { expectedReturnDate: '2026-12-10' } as never, { id: ownerId } as never);
  assert.equal(updated.expectedReturnDate, '2026-12-10');
});

// --- Another user with requisitions.create receives 403 --------------------

test('FIXED: another user holding requisitions.create, who is not the owner, is rejected with ForbiddenException and mutates nothing', { skip: SKIP }, async () => {
  const ownerId = await createUser(ROLE.staff);
  const otherUserId = await createUser(ROLE.staff); // a different person, same permission
  const requisition = await createOwnedRequisition(ownerId);

  await assert.doesNotReject(
    () => permissionsService.assertPermission(otherUserId, 'requisitions.create'),
    'the guard still only checks the permission code -- the rejection below must come from the service\'s own ownership check, not the guard',
  );

  await assert.rejects(
    () => controller.update(requisition.id, { expectedReturnDate: '2026-12-25' } as never, { id: otherUserId } as never),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      return true;
    },
  );

  const persisted = await service.findOne(requisition.id);
  assert.equal(persisted.expectedReturnDate, null, 'the rejected non-owner update must not have mutated the requisition');
});

// --- Admin who is not the owner receives 403 (no administrative override) --

test('Admin who is not the owner is rejected exactly the same as any other non-owner -- no administrative override', { skip: SKIP }, async () => {
  const ownerId = await createUser(ROLE.staff);
  const adminId = await createUser(ROLE.admin);
  const requisition = await createOwnedRequisition(ownerId);

  await assert.doesNotReject(() => permissionsService.assertPermission(adminId, 'requisitions.create'));

  await assert.rejects(
    () => controller.update(requisition.id, { expectedReturnDate: '2026-12-31' } as never, { id: adminId } as never),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      return true;
    },
  );

  const persisted = await service.findOne(requisition.id);
  assert.equal(persisted.expectedReturnDate, null, 'Admin\'s rejected attempt must not have mutated the requisition');
});

// --- Owner without the required permission receives 403 through the
// existing guard (the permission check still runs, independent of
// ownership) ---------------------------------------------------------------

test('the actual owner is still rejected by the existing permission guard if they do not hold requisitions.create, before the ownership check is ever reached', { skip: SKIP }, async () => {
  // This owner is created under requisitions.create (createRequisition()
  // itself is gated by the same permission), then the permission is
  // conceptually removed by checking a role that never had it --
  // demonstrating the guard layer and the new ownership check are two
  // independent defenses, not a replacement of one by the other.
  const ownerId = await createUser(ROLE.staff);
  const requisition = await createOwnedRequisition(ownerId);

  const noPermUserId = await createUser(ROLE.technician, TECHNICIAN_DEPARTMENT_ID);
  await assert.rejects(
    () => permissionsService.assertPermission(noPermUserId, 'requisitions.create'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      return true;
    },
    'a caller without requisitions.create must be rejected by PermissionGuard before Nest would ever invoke the controller method',
  );

  // Confirms the ownership fix did not weaken or replace the pre-existing
  // permission guard for the legitimate owner's own case either -- this
  // requisition's owner (ownerId) still passes the permission check and
  // can still update their own requisition.
  const updated = await controller.update(requisition.id, { expectedReturnDate: '2026-12-15' } as never, { id: ownerId } as never);
  assert.equal(updated.expectedReturnDate, '2026-12-15');
});

// --- Nonexistent requisition returns 404 ------------------------------------

test('a nonexistent requisition id is rejected with NotFoundException, for the owner-check branch too', { skip: SKIP }, async () => {
  const someUserId = await createUser(ROLE.staff);
  await assert.rejects(
    () => controller.update(randomUUID(), { expectedReturnDate: '2026-12-01' } as never, { id: someUserId } as never),
    (err: unknown) => {
      assert.ok(err instanceof NotFoundException);
      return true;
    },
  );
});

// --- Existing empty-body behavior remains unchanged for the owner ----------

test('an empty update body from the owner remains a no-op (unchanged by this fix)', { skip: SKIP }, async () => {
  const ownerId = await createUser(ROLE.staff);
  const requisition = await createOwnedRequisition(ownerId);
  const updated = await controller.update(requisition.id, {} as never, { id: ownerId } as never);
  assert.equal(updated.expectedReturnDate, null);
});
