import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { WorkAssignmentController } from './work-assignments.controller';
import type { WorkAssignmentService } from './work-assignments.service';
import type { TeamMemberService } from '../team-members/team-members.service';
import type { PermissionsService } from '../auth/permissions.service';
import type { User } from '../user-access/entities/user.entity';

function makeUser(id: string): User { return { id } as User; }

function makeController(options: { permissions?: string[] } = {}) {
  const calls: Record<string, unknown>[] = [];
  const service = { findAll: async (query: Record<string, unknown>) => { calls.push(query); return calls; } } as unknown as WorkAssignmentService;
  const members = { findByUserId: async (id: string) => ({ id }) } as unknown as TeamMemberService;
  const permissions = { getPermissionCodesForUser: async () => new Set(options.permissions ?? []) } as unknown as PermissionsService;
  return { controller: new WorkAssignmentController(service, members, permissions), calls };
}

test('ordinary user can query their assignments using canonical authenticated UUID', async () => {
  const { controller, calls } = makeController();
  await controller.findAll(makeUser('user-1'), 'user-1', undefined, undefined, 'schedule-1');
  assert.equal(calls[0].teamMemberId, 'user-1');
  assert.equal(calls[0].scheduledJobId, 'schedule-1');
});

test('ordinary user cannot request another user’s assignments by query parameter', async () => {
  const { controller, calls } = makeController();
  await assert.rejects(() => controller.findAll(makeUser('user-1'), 'user-2'), ForbiddenException);
  assert.equal(calls.length, 0);
});

test('ordinary user cannot omit teamMemberId to request the whole assignment collection', async () => {
  const { controller, calls } = makeController();
  await assert.rejects(() => controller.findAll(makeUser('user-1')), ForbiddenException);
  assert.equal(calls.length, 0);
});

test('work_assignments.read retains broad access for authorized manager', async () => {
  const { controller, calls } = makeController({ permissions: ['work_assignments.read'] });
  await controller.findAll(makeUser('manager-1'));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].teamMemberId, undefined);
});
