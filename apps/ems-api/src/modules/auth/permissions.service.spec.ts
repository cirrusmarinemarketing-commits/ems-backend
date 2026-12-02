import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { PermissionsService } from './permissions.service';

// Implement -- Quotation Permissions & Accepted Immutability: assertPermission
// is the composed permission-code + access-scope check extracted out of
// PermissionGuard (which now just delegates to it), so controller-level and
// service-level authorization share one implementation. This is the same
// 9-case matrix permission.guard.spec.ts used to test inline against the
// guard's own fakes -- moved here since the actual logic now lives in this
// service, not the guard. Fakes `DataSource.query` directly, routed by a
// substring of the SQL (this repo's existing node:test convention, e.g.
// team-members.service.spec.ts's makeFakeDataSource).
function makeService(opts: {
  codes?: string[];
  domain?: 'field' | 'office' | 'shared' | null;
  scope?: 'field_only' | 'office_only' | 'hybrid' | null;
  technician?: boolean;
  technicianOrAdmin?: boolean;
}) {
  const dataSource = {
    query: async (sql: string) => {
      if (sql.includes('core.role_permissions')) {
        return (opts.codes ?? []).map((code) => ({ code }));
      }
      // claude_prompt.txt ("update the backend code so it matches this
      // schema"): access_scope moved to core.user_accounts.
      if (sql.includes('FROM core.user_accounts')) {
        return [{ access_scope: opts.scope ?? null }];
      }
      if (sql.includes('FROM core.user_roles ur') && sql.includes("r.name = 'Technician'")) {
        return [{ exists: opts.technician ?? false }];
      }
      if (sql.includes('FROM core.user_roles ur') && sql.includes("r.name IN ('Technician', 'Admin')")) {
        return [{ exists: opts.technicianOrAdmin ?? false }];
      }
      if (sql.includes('FROM core.permissions')) {
        return [{ domain: opts.domain ?? null }];
      }
      return [];
    },
  } as unknown as ConstructorParameters<typeof PermissionsService>[0];
  return new PermissionsService(dataSource);
}

test('missing the base permission grant -- rejected before access scope is even checked', async () => {
  const service = makeService({ codes: [], domain: 'office', scope: 'hybrid' });
  await assert.rejects(() => service.assertPermission('u1', 'work_orders.create'), ForbiddenException);
});

test('shared-domain permission -- access scope never restricts it even when it would otherwise mismatch', async () => {
  const service = makeService({ codes: ['attendance.create'], domain: 'shared', scope: 'field_only' });
  await assert.doesNotReject(() => service.assertPermission('u1', 'attendance.create'));
});

test('null access scope (unrestricted/non-human account) -- bypasses the domain check entirely', async () => {
  const service = makeService({ codes: ['inventory.create'], domain: 'field', scope: null });
  await assert.doesNotReject(() => service.assertPermission('u1', 'inventory.create'));
});

test('hybrid access scope -- allowed on both field and office domains', async () => {
  const fieldService = makeService({ codes: ['inventory.create'], domain: 'field', scope: 'hybrid' });
  await assert.doesNotReject(() => fieldService.assertPermission('u1', 'inventory.create'));
  const officeService = makeService({ codes: ['settings.update'], domain: 'office', scope: 'hybrid' });
  await assert.doesNotReject(() => officeService.assertPermission('u1', 'settings.update'));
});

test('field_only access scope -- allowed on a field-domain permission', async () => {
  const service = makeService({ codes: ['inventory.create'], domain: 'field', scope: 'field_only' });
  await assert.doesNotReject(() => service.assertPermission('u1', 'inventory.create'));
});

test('field_only access scope -- rejected on an office-domain permission, even though the role grants it', async () => {
  const service = makeService({ codes: ['settings.update'], domain: 'office', scope: 'field_only' });
  await assert.rejects(
    () => service.assertPermission('u1', 'settings.update'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.match((err as ForbiddenException).message, /access scope is field_only.*office-side permission/);
      return true;
    },
  );
});

test('office_only access scope -- rejected on a field-domain permission, even though the role grants it', async () => {
  const service = makeService({ codes: ['inventory.create'], domain: 'field', scope: 'office_only' });
  await assert.rejects(
    () => service.assertPermission('u1', 'inventory.create'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.match((err as ForbiddenException).message, /access scope is office_only.*field-side permission/);
      return true;
    },
  );
});

test('office_only access scope -- allowed on an office-domain permission', async () => {
  const service = makeService({ codes: ['settings.update'], domain: 'office', scope: 'office_only' });
  await assert.doesNotReject(() => service.assertPermission('u1', 'settings.update'));
});

// Quotation-specific dynamic authorization (Implement -- Quotation
// Permissions & Accepted Immutability, §4): the exact scenario the task
// calls out by name -- a user with sales.approve but not sales.update must
// still be able to perform the transition that requires it, and vice versa.
test('sales.approve without sales.update -- permitted for the code it actually holds', async () => {
  const service = makeService({ codes: ['sales.approve'], domain: 'office', scope: 'hybrid' });
  await assert.doesNotReject(() => service.assertPermission('u1', 'sales.approve'));
  await assert.rejects(() => service.assertPermission('u1', 'sales.update'), ForbiddenException);
});

test('sales.update without sales.approve -- cannot satisfy a check that requires sales.approve', async () => {
  const service = makeService({ codes: ['sales.update'], domain: 'office', scope: 'hybrid' });
  await assert.doesNotReject(() => service.assertPermission('u1', 'sales.update'));
  await assert.rejects(() => service.assertPermission('u1', 'sales.approve'), ForbiddenException);
});

test('technician may use a missing permission only on a self-scoped endpoint', async () => {
  const service = makeService({ technician: true, codes: [], domain: 'shared' });
  await assert.doesNotReject(() => service.assertPermissionOrTechnician('u1', 'attendance.read'));
});

test('non-technician without the required permission remains forbidden', async () => {
  const service = makeService({ technician: false, codes: [] });
  await assert.rejects(
    () => service.assertPermissionOrTechnician('u1', 'attendance.read'),
    (err: unknown) => err instanceof ForbiddenException && /Missing permission: attendance\.read/.test(err.message),
  );
});

test('shared Technician self-service permission remains available across access scopes', async () => {
  const service = makeService({ technician: true, codes: [], domain: 'shared', scope: 'office_only' });
  await assert.doesNotReject(() => service.assertPermissionOrTechnician('u1', 'attendance.read'));
});

test('Admin is accepted for the technician app Work Order check-in path', async () => {
  const service = makeService({ technicianOrAdmin: true });
  await assert.doesNotReject(() => service.assertIsTechnicianOrAdmin('u1', 'check in to a Work Order'));
});

test('other roles remain barred from technician Work Order check-in', async () => {
  const service = makeService({ technicianOrAdmin: false });
  await assert.rejects(
    () => service.assertIsTechnicianOrAdmin('u1', 'check in to a Work Order'),
    (err: unknown) => err instanceof ForbiddenException && /Only Technician or Admin accounts/.test(err.message),
  );
});
