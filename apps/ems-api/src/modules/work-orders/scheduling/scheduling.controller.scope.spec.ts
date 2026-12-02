import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { PERMISSION_KEY } from '../../auth/decorators/require-permission.decorator';
import { ScheduledJobController } from './scheduling.controller';
import type { ScheduledJobService } from './scheduling.service';
import type { WorkAssignmentService } from '../../work-assignments/work-assignments.service';
import type { PermissionsService } from '../../auth/permissions.service';
import type { User } from '../../user-access/entities/user.entity';

function makeUser(id: string): User { return { id } as User; }

function makeController(options: { permissions?: string[]; scheduledIds?: string[] } = {}) {
  const calls: { method: string; value?: unknown }[] = [];
  const scheduledJobs = [{ id: 'schedule-1' }, { id: 'schedule-2' }, { id: 'schedule-other' }];
  const service = {
    findAll: async () => { calls.push({ method: 'findAll' }); return scheduledJobs; },
    findByIds: async (ids: string[]) => { calls.push({ method: 'findByIds', value: ids }); return scheduledJobs.filter((job) => ids.includes(job.id)); },
    findOne: async (id: string) => { calls.push({ method: 'findOne', value: id }); return scheduledJobs.find((job) => job.id === id) ?? null; },
  } as unknown as ScheduledJobService;
  const assignments = {
    findAll: async (query: Record<string, string>) => {
      calls.push({ method: 'assignments', value: query });
      return (options.scheduledIds ?? []).filter((scheduledJobId) => !query.scheduledJobId || query.scheduledJobId === scheduledJobId).map((scheduledJobId) => ({ scheduledJobId }));
    },
  } as unknown as WorkAssignmentService;
  const permissions = {
    getPermissionCodesForUser: async () => new Set(options.permissions ?? []),
  } as unknown as PermissionsService;
  const Controller = ScheduledJobController as any;
  return { controller: new Controller(service, assignments, permissions), calls };
}

test('Technician schedule list is restricted to scheduled jobs in that user’s assignments', async () => {
  const { controller, calls } = makeController({ permissions: ['work_orders.read'], scheduledIds: ['schedule-1'] });
  const result = await controller.findAll(makeUser('tech-1'));
  assert.deepEqual(calls.find((call) => call.method === 'assignments')?.value, { teamMemberId: 'tech-1' });
  assert.deepEqual(calls.find((call) => call.method === 'findByIds')?.value, ['schedule-1']);
  assert.deepEqual(result, [{ id: 'schedule-1' }]);
});

test('Technician cannot fetch a schedule detail outside their assignments', async () => {
  const { controller } = makeController({ permissions: ['work_orders.read'], scheduledIds: ['schedule-1'] });
  await assert.rejects(() => controller.findOne('schedule-other', makeUser('tech-1')), ForbiddenException);
});

test('Technician can fetch an assigned schedule detail', async () => {
  const { controller } = makeController({ permissions: ['work_orders.read'], scheduledIds: ['schedule-1'] });
  assert.deepEqual(await controller.findOne('schedule-1', makeUser('tech-1')), { id: 'schedule-1' });
});

test('empty schedule assignments return an empty list without requesting all schedules', async () => {
  const { controller, calls } = makeController({ permissions: ['work_orders.read'] });
  assert.deepEqual(await controller.findAll(makeUser('tech-1')), []);
  assert.deepEqual(calls, [
    { method: 'assignments', value: { teamMemberId: 'tech-1' } },
    { method: 'findByIds', value: [] },
  ]);
});

test('duplicate assignment schedule IDs are deduplicated before the schedule query', async () => {
  const { controller, calls } = makeController({ permissions: ['work_orders.read'], scheduledIds: ['schedule-1', 'schedule-1'] });
  await controller.findAll(makeUser('tech-1'));
  assert.deepEqual(calls.find((call) => call.method === 'findByIds')?.value, ['schedule-1']);
});

test('work_orders.update retains broad schedule list and detail access', async () => {
  const { controller, calls } = makeController({ permissions: ['work_orders.read', 'work_orders.update'] });
  const result = await controller.findAll(makeUser('manager-1'));
  assert.equal(calls.some((call) => call.method === 'assignments' || call.method === 'findByIds'), false);
  assert.equal((result as unknown[]).length, 3);
  assert.deepEqual(await controller.findOne('schedule-other', makeUser('manager-1')), { id: 'schedule-other' });
});

test('schedule read handlers remain guarded by work_orders.read', () => {
  assert.equal(Reflect.getMetadata(PERMISSION_KEY, ScheduledJobController.prototype.findAll), 'work_orders.read');
  assert.equal(Reflect.getMetadata(PERMISSION_KEY, ScheduledJobController.prototype.findOne), 'work_orders.read');
});
