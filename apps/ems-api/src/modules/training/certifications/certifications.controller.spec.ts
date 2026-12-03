import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { CertificationController } from './certifications.controller';
import type { CertificationService } from './certifications.service';
import type { PermissionsService } from '../../auth/permissions.service';
import type { User } from '../../user-access/entities/user.entity';

// [Complete EMS Backend Security Audit, claude_prompt.txt v225 --
// Finding 4] Before this round, findAll()/findOne() had no ownership
// check -- any training.read holder, including Staff, could see every
// employee's certification record.
function makeUser(id: string): User { return { id } as User; }

function makeController(options: { technician?: boolean; staff?: boolean; permissions?: string[]; scope?: string } = {}) {
  const rows = [
    { id: 'cert-1', memberId: 'staff-1', certName: 'Welding' },
    { id: 'cert-2', memberId: 'other-1', certName: 'Forklift' },
  ];
  const calls: { method: string; id?: string }[] = [];
  const service = {
    findAll: async () => { calls.push({ method: 'findAll' }); return rows; },
    findAllForMember: async (memberId: string) => { calls.push({ method: 'findAllForMember', id: memberId }); return rows.filter((r) => r.memberId === memberId); },
    findOne: async (id: string) => rows.find((r) => r.id === id) ?? null,
  } as unknown as CertificationService;
  const permissions = {
    isTechnician: async () => options.technician ?? false,
    isStaff: async () => options.staff ?? false,
    getPermissionCodesForUser: async () => new Set(options.permissions ?? []),
    assertPermission: async () => {
      if (options.permissions?.includes('training.update') && options.scope === 'field_only') {
        throw new ForbiddenException('training.update is outside the account access scope');
      }
    },
  } as unknown as PermissionsService;
  const Controller = CertificationController as any;
  return { controller: new Controller(service, permissions), calls };
}

test('Staff listing certifications gets only their OWN', async () => {
  const { controller, calls } = makeController({ staff: true, permissions: ['training.read'] });
  const result = await controller.findAll(makeUser('staff-1')) as { id: string }[];
  assert.deepEqual(result.map((r) => r.id), ['cert-1']);
  assert.deepEqual(calls, [{ method: 'findAllForMember', id: 'staff-1' }]);
});

test('Staff attempting to read ANOTHER employee\'s certification by id is rejected', async () => {
  const { controller } = makeController({ staff: true, permissions: ['training.read'] });
  await assert.rejects(() => controller.findOne('cert-2', makeUser('staff-1')), ForbiddenException);
});

test('Staff reading their OWN certification by id succeeds', async () => {
  const { controller } = makeController({ staff: true, permissions: ['training.read'] });
  const result = await controller.findOne('cert-1', makeUser('staff-1'));
  assert.equal((result as { id: string }).id, 'cert-1');
});

test('Manager (non-Technician, non-Staff) retains the existing broad read', async () => {
  const { controller, calls } = makeController({ permissions: ['training.read'] });
  const result = await controller.findAll(makeUser('manager-1')) as unknown[];
  assert.equal(result.length, 2);
  assert.equal(calls.some((c) => c.method === 'findAll'), true);
});

test('Staff with an effective training.update permission (multi-role) retains broad access', async () => {
  const { controller, calls } = makeController({ staff: true, permissions: ['training.read', 'training.update'] });
  await controller.findAll(makeUser('staff-manager-1'));
  assert.equal(calls.some((c) => c.method === 'findAll'), true);
});

test('Staff with a scope-incompatible training.update grant remains self-scoped', async () => {
  const { controller, calls } = makeController({ staff: true, permissions: ['training.read', 'training.update'], scope: 'field_only' });
  await controller.findAll(makeUser('staff-1'));
  assert.equal(calls.some((c) => c.method === 'findAllForMember'), true);
});
