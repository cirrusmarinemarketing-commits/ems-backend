import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { KpiGoalController } from './kpi.controller';
import type { KpiGoalService } from './kpi.service';
import type { PermissionsService } from '../auth/permissions.service';
import type { User } from '../user-access/entities/user.entity';

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 4] Before this round, findAll()/findOne() had no ownership check
// -- any kpi.read holder (including Staff) could see another named
// employee's individual performance goal.
function makeUser(id: string): User { return { id } as User; }

function makeController(options: { technician?: boolean; staff?: boolean; permissions?: string[] } = {}) {
  const rows = [
    { id: 'goal-1', assignedTo: 'staff-1', targetValue: '100' },
    { id: 'goal-2', assignedTo: 'other-1', targetValue: '200' },
    { id: 'goal-3', assignedTo: null, targetValue: '300' },
  ];
  const calls: { method: string; id?: string }[] = [];
  const service = {
    findAll: async () => { calls.push({ method: 'findAll' }); return rows; },
    findAllForAssigneeOrUnassigned: async (assignedTo: string) => {
      calls.push({ method: 'findAllForAssigneeOrUnassigned', id: assignedTo });
      return rows.filter((r) => r.assignedTo === assignedTo || r.assignedTo === null);
    },
    findOne: async (id: string) => rows.find((r) => r.id === id) ?? null,
  } as unknown as KpiGoalService;
  const permissions = {
    isTechnician: async () => options.technician ?? false,
    isStaff: async () => options.staff ?? false,
    getPermissionCodesForUser: async () => new Set(options.permissions ?? []),
    assertPermission: async () => {},
  } as unknown as PermissionsService;
  const Controller = KpiGoalController as any;
  return { controller: new Controller(service, permissions), calls };
}

test('Staff listing KPI goals gets their OWN goal plus unassigned (company-wide) goals, not another employee\'s', async () => {
  const { controller } = makeController({ staff: true, permissions: ['kpi.read'] });
  const result = await controller.findAll(makeUser('staff-1')) as { id: string }[];
  assert.deepEqual(result.map((r) => r.id).sort(), ['goal-1', 'goal-3']);
});

test('Staff attempting to read ANOTHER employee\'s KPI goal by id is rejected', async () => {
  const { controller } = makeController({ staff: true, permissions: ['kpi.read'] });
  await assert.rejects(() => controller.findOne('goal-2', makeUser('staff-1')), ForbiddenException);
});

test('Staff reading an unassigned (company-wide) KPI goal by id succeeds', async () => {
  const { controller } = makeController({ staff: true, permissions: ['kpi.read'] });
  const result = await controller.findOne('goal-3', makeUser('staff-1'));
  assert.equal((result as { id: string }).id, 'goal-3');
});

test('Manager (non-Technician, non-Staff) retains the existing broad read', async () => {
  const { controller, calls } = makeController({ permissions: ['kpi.read'] });
  const result = await controller.findAll(makeUser('manager-1')) as unknown[];
  assert.equal(result.length, 3);
  assert.equal(calls.some((c) => c.method === 'findAll'), true);
});
