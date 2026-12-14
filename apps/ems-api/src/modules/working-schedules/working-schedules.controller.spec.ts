import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { WorkingScheduleController } from './working-schedules.controller';
import type { WorkingScheduleService } from './working-schedules.service';
import type { TeamMemberService } from '../team-members/team-members.service';
import type { PermissionsService } from '../auth/permissions.service';
import type { User } from '../user-access/entities/user.entity';

// [Complete EMS Backend Security Audit, claude_prompt.txt v225 --
// Finding 5] findAll()/findCurrent() on this controller were already
// self-scoped by an earlier round, but findOne() was missed -- a
// non-elevated caller could bypass the list-level scoping entirely by
// fetching another employee's WorkingSchedule row directly by id.
function makeUser(id: string): User { return { id } as User; }

function makeController(options: { canSeeAll?: boolean; resolvedMemberId?: string | null } = {}) {
  const rows = [
    { id: 'ws-1', employeeId: 'tm-1' },
    { id: 'ws-2', employeeId: 'tm-2' },
  ];
  const service = {
    findOne: async (id: string) => rows.find((r) => r.id === id) ?? null,
  } as unknown as WorkingScheduleService;
  const teamMemberService = {
    findByUserId: async () => options.resolvedMemberId === undefined ? { id: 'tm-1' } : (options.resolvedMemberId ? { id: options.resolvedMemberId } : null),
  } as unknown as TeamMemberService;
  const permissions = {
    getPermissionCodesForUser: async () => new Set(options.canSeeAll ? ['attendance.read', 'attendance.update'] : ['attendance.read']),
  } as unknown as PermissionsService;
  const Controller = WorkingScheduleController as any;
  return new Controller(service, teamMemberService, permissions);
}

test('a non-elevated caller reading their OWN working schedule by id succeeds', async () => {
  const controller = makeController({ canSeeAll: false, resolvedMemberId: 'tm-1' });
  const result = await controller.findOne('ws-1', makeUser('u1'));
  assert.equal((result as { id: string }).id, 'ws-1');
});

test('a non-elevated caller attempting to read ANOTHER employee\'s working schedule by id is rejected', async () => {
  const controller = makeController({ canSeeAll: false, resolvedMemberId: 'tm-1' });
  await assert.rejects(() => controller.findOne('ws-2', makeUser('u1')), ForbiddenException);
});

test('a non-elevated caller with no linked employee profile is rejected, not given a record', async () => {
  const controller = makeController({ canSeeAll: false, resolvedMemberId: null });
  await assert.rejects(() => controller.findOne('ws-1', makeUser('u1')), ForbiddenException);
});

test('an elevated caller (attendance.update) can read any employee\'s working schedule by id', async () => {
  const controller = makeController({ canSeeAll: true });
  const result = await controller.findOne('ws-2', makeUser('manager-1'));
  assert.equal((result as { id: string }).id, 'ws-2');
});
