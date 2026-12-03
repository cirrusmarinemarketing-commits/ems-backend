import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { ToolCheckoutController } from './checkouts.controller';
import type { ToolCheckoutService } from './checkouts.service';
import type { PermissionsService } from '../../../auth/permissions.service';
import type { User } from '../../../user-access/entities/user.entity';

// [Complete EMS Backend Security Audit, claude_prompt.txt v225 --
// Finding 3] Before this round, findAll()/findOne() had no ownership
// check -- any assets.read holder, including Staff, could see every
// employee's tool-borrowing history.
function makeUser(id: string): User { return { id } as User; }

function makeController(options: { technician?: boolean; staff?: boolean; permissions?: string[]; scope?: string } = {}) {
  const rows = [
    { id: 'co-1', borrowerId: 'staff-1', toolId: 'tool-a' },
    { id: 'co-2', borrowerId: 'other-1', toolId: 'tool-b' },
  ];
  const calls: { method: string; id?: string }[] = [];
  const service = {
    findAll: async () => { calls.push({ method: 'findAll' }); return rows; },
    findAllForBorrower: async (borrowerId: string) => { calls.push({ method: 'findAllForBorrower', id: borrowerId }); return rows.filter((r) => r.borrowerId === borrowerId); },
    findOne: async (id: string) => rows.find((r) => r.id === id) ?? null,
  } as unknown as ToolCheckoutService;
  const permissions = {
    isTechnician: async () => options.technician ?? false,
    isStaff: async () => options.staff ?? false,
    getPermissionCodesForUser: async () => new Set(options.permissions ?? []),
    assertPermission: async () => {
      if (options.permissions?.includes('assets.update') && options.scope === 'field_only') {
        throw new ForbiddenException('assets.update is outside the account access scope');
      }
    },
  } as unknown as PermissionsService;
  const Controller = ToolCheckoutController as any;
  return { controller: new Controller(service, permissions), calls };
}

test('Staff listing tool checkouts gets only their OWN', async () => {
  const { controller, calls } = makeController({ staff: true, permissions: ['assets.read'] });
  const result = await controller.findAll(makeUser('staff-1')) as { id: string }[];
  assert.deepEqual(result.map((r) => r.id), ['co-1']);
  assert.deepEqual(calls, [{ method: 'findAllForBorrower', id: 'staff-1' }]);
});

test('Staff attempting to read ANOTHER employee\'s tool checkout by id is rejected', async () => {
  const { controller } = makeController({ staff: true, permissions: ['assets.read'] });
  await assert.rejects(() => controller.findOne('co-2', makeUser('staff-1')), ForbiddenException);
});

test('Staff reading their OWN tool checkout by id succeeds', async () => {
  const { controller } = makeController({ staff: true, permissions: ['assets.read'] });
  const result = await controller.findOne('co-1', makeUser('staff-1'));
  assert.equal((result as { id: string }).id, 'co-1');
});

test('Viewer (non-Technician, non-Staff) retains the existing broad read -- no documented self-service-only text', async () => {
  const { controller, calls } = makeController({ permissions: ['assets.read'] });
  const result = await controller.findAll(makeUser('viewer-1')) as unknown[];
  assert.equal(result.length, 2);
  assert.equal(calls.some((c) => c.method === 'findAll'), true);
});

test('Staff with an effective assets.update permission (multi-role) retains broad access', async () => {
  const { controller, calls } = makeController({ staff: true, permissions: ['assets.read', 'assets.update'] });
  await controller.findAll(makeUser('staff-manager-1'));
  assert.equal(calls.some((c) => c.method === 'findAll'), true);
});

test('Staff with a scope-incompatible assets.update grant remains self-scoped', async () => {
  const { controller, calls } = makeController({ staff: true, permissions: ['assets.read', 'assets.update'], scope: 'field_only' });
  await controller.findAll(makeUser('staff-1'));
  assert.equal(calls.some((c) => c.method === 'findAllForBorrower'), true);
});
