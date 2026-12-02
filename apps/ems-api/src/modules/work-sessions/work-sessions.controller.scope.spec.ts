import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { WorkSessionController } from './work-sessions.controller';
import type { WorkSessionService } from './work-sessions.service';
import type { WorkAssignmentService } from '../work-assignments/work-assignments.service';
import type { PermissionsService } from '../auth/permissions.service';
import type { User } from '../user-access/entities/user.entity';

function makeUser(id: string): User { return { id } as User; }

function makeController(options: { assignments?: Array<Record<string, unknown>>; permissions?: string[] } = {}) {
  const calls: Array<Record<string, unknown>> = [];
  const service = {
    findAll: async (query: Record<string, unknown>) => { calls.push(query); return [{ ...query, userId: query.userId ?? 'coworker' }]; },
  } as unknown as WorkSessionService;
  const assignments = { findAll: async (query: Record<string, unknown>) => { calls.push({ assignmentsQuery: query }); return options.assignments ?? []; } } as unknown as WorkAssignmentService;
  const permissions = {
    assertPermissionOrTechnician: async () => undefined,
    getPermissionCodesForUser: async () => new Set(options.permissions ?? []),
  } as unknown as PermissionsService;
  return { controller: new WorkSessionController(service, assignments, permissions), calls };
}

test('ordinary user defaults session listing to their authenticated user UUID', async () => {
  const { controller, calls } = makeController();
  await controller.findAll(makeUser('user-1'));
  assert.deepEqual(calls[0], { userId: 'user-1', status: undefined });
});

test('ordinary user cannot use an unassigned Work Order ID to widen session scope', async () => {
  const { controller, calls } = makeController({ assignments: [{ workOrderId: 'assigned-1' }] });
  await assert.rejects(() => controller.findAll(makeUser('user-1'), 'coworker', undefined, undefined, 'other-order'), ForbiddenException);
  assert.equal(calls.some((call) => 'userId' in call && !('assignmentsQuery' in call)), false);
});

test('assigned Work Order retains shared operational session visibility', async () => {
  const { controller, calls } = makeController({ assignments: [{ workOrderId: 'assigned-1' }] });
  const rows = await controller.findAll(makeUser('user-1'), undefined, undefined, undefined, 'assigned-1');
  assert.deepEqual(calls[1], { userId: undefined, status: undefined, workOrderId: 'assigned-1', scheduledJobId: undefined, taskId: undefined });
  assert.equal((rows as unknown as Array<Record<string, unknown>>)[0].userId, 'coworker');
});

test('work_orders.update retains broad session query behavior', async () => {
  const { controller, calls } = makeController({ permissions: ['work_orders.update'] });
  await controller.findAll(makeUser('manager-1'), 'user-2');
  assert.deepEqual(calls[0], { userId: 'user-2', status: undefined, projectId: undefined, workOrderId: undefined, scheduledJobId: undefined, taskId: undefined });
  assert.equal(calls.some((call) => 'assignmentsQuery' in call), false);
});
