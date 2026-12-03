import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { ExpenseClaimController } from './expense-claims.controller';
import type { ExpenseClaimService } from './expense-claims.service';
import type { PermissionsService } from '../auth/permissions.service';
import type { User } from '../user-access/entities/user.entity';

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 4] Before this round, findAll()/findOne() had NO ownership check
// at all -- any expense_claims.read holder (including Staff, whose own
// role description is "Create/read access on OWN operational records")
// could list or fetch every employee's expense claims, including amounts,
// receipt URLs, and review notes.
function makeUser(id: string): User { return { id } as User; }

function makeController(options: { technician?: boolean; staff?: boolean; permissions?: string[]; scope?: string } = {}) {
  const rows = [
    { id: 'claim-1', submitterId: 'staff-1', totalAmount: '100.00' },
    { id: 'claim-2', submitterId: 'other-1', totalAmount: '200.00' },
  ];
  const calls: { method: string; id?: string }[] = [];
  const service = {
    findAll: async () => { calls.push({ method: 'findAll' }); return rows; },
    findAllForSubmitter: async (submitterId: string) => { calls.push({ method: 'findAllForSubmitter', id: submitterId }); return rows.filter((r) => r.submitterId === submitterId); },
    findOne: async (id: string) => rows.find((r) => r.id === id) ?? null,
  } as unknown as ExpenseClaimService;
  const permissions = {
    isTechnician: async () => options.technician ?? false,
    isStaff: async () => options.staff ?? false,
    getPermissionCodesForUser: async () => new Set(options.permissions ?? []),
    assertPermission: async () => {
      if (options.permissions?.includes('expense_claims.update') && options.scope === 'field_only') {
        throw new ForbiddenException('expense_claims.update is outside the account access scope');
      }
    },
  } as unknown as PermissionsService;
  const Controller = ExpenseClaimController as any;
  return { controller: new Controller(service, permissions), calls };
}

test('Staff listing expense claims gets only their OWN submissions', async () => {
  const { controller, calls } = makeController({ staff: true, permissions: ['expense_claims.read'] });
  const result = await controller.findAll(makeUser('staff-1'));
  assert.deepEqual(result, [{ id: 'claim-1', submitterId: 'staff-1', totalAmount: '100.00' }]);
  assert.deepEqual(calls, [{ method: 'findAllForSubmitter', id: 'staff-1' }]);
});

test('Staff attempting to read ANOTHER employee\'s expense claim by id is rejected', async () => {
  const { controller } = makeController({ staff: true, permissions: ['expense_claims.read'] });
  await assert.rejects(() => controller.findOne('claim-2', makeUser('staff-1')), ForbiddenException);
});

test('Staff reading their OWN expense claim by id succeeds', async () => {
  const { controller } = makeController({ staff: true, permissions: ['expense_claims.read'] });
  const result = await controller.findOne('claim-1', makeUser('staff-1'));
  assert.equal((result as { id: string }).id, 'claim-1');
});

test('Manager (non-Technician, non-Staff) retains the existing broad read -- role is documented org-wide read-only', async () => {
  const { controller, calls } = makeController({ technician: false, staff: false, permissions: ['expense_claims.read'] });
  const result = await controller.findAll(makeUser('manager-1'));
  assert.equal((result as unknown[]).length, 2);
  assert.equal(calls.some((c) => c.method === 'findAll'), true);
});

test('Accountant (expense_claims.approve holder, non-Staff) can read any employee\'s expense claim by id', async () => {
  const { controller } = makeController({ technician: false, staff: false, permissions: ['expense_claims.read', 'expense_claims.approve'] });
  const result = await controller.findOne('claim-2', makeUser('accountant-1'));
  assert.equal((result as { id: string }).id, 'claim-2');
});

test('Staff with an effective expense_claims.update permission (multi-role) retains broad access', async () => {
  const { controller, calls } = makeController({ staff: true, permissions: ['expense_claims.read', 'expense_claims.update'] });
  await controller.findAll(makeUser('staff-manager-1'));
  assert.equal(calls.some((c) => c.method === 'findAll'), true);
});

test('Staff with a scope-incompatible expense_claims.update grant remains self-scoped', async () => {
  const { controller, calls } = makeController({ staff: true, permissions: ['expense_claims.read', 'expense_claims.update'], scope: 'field_only' });
  await controller.findAll(makeUser('staff-1'));
  assert.equal(calls.some((c) => c.method === 'findAllForSubmitter'), true);
});
