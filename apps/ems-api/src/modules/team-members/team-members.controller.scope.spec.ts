import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { PERMISSION_KEY } from '../auth/decorators/require-permission.decorator';
import { TeamMemberController } from './team-members.controller';
import type { TeamMemberService } from './team-members.service';
import type { PermissionsService } from '../auth/permissions.service';
import type { User } from '../user-access/entities/user.entity';

function makeUser(id: string): User { return { id } as User; }

function makeController(options: { technician?: boolean; staff?: boolean; permissions?: string[]; scope?: string; missingSelf?: boolean } = {}) {
  const calls: { method: string; id?: string }[] = [];
  const rows = [{ id: 'tech-1', name: 'Tech One' }, { id: 'other-1', name: 'Other Person' }];
  const service = {
    findAll: async () => { calls.push({ method: 'findAll' }); return rows; },
    findOne: async (id: string) => { calls.push({ method: 'findOne', id }); return rows.find((row) => row.id === id) ?? null; },
    findByUserId: async (id: string) => { calls.push({ method: 'findByUserId', id }); return options.missingSelf ? null : rows.find((row) => row.id === id) ?? null; },
  } as unknown as TeamMemberService;
  const permissions = {
    isTechnician: async () => options.technician ?? false,
    isStaff: async () => options.staff ?? false,
    getPermissionCodesForUser: async () => new Set(options.permissions ?? []),
    assertPermission: async () => {
      if (options.permissions?.includes('team_members.update') && options.scope === 'field_only') {
        throw new ForbiddenException('team_members.update is outside the account access scope');
      }
    },
  } as unknown as PermissionsService;
  const Controller = TeamMemberController as any;
  return { controller: new Controller(service, permissions), calls };
}

test('Technician team-member list contains only their own person record', async () => {
  const { controller, calls } = makeController({ technician: true, permissions: ['team_members.read'] });
  assert.deepEqual(await controller.findAll(makeUser('tech-1')), [{ id: 'tech-1', name: 'Tech One' }]);
  assert.deepEqual(calls, [{ method: 'findByUserId', id: 'tech-1' }]);
});

test('Technician cannot retrieve another team-member detail by changing the path ID', async () => {
  const { controller } = makeController({ technician: true, permissions: ['team_members.read'] });
  await assert.rejects(() => controller.findOne('other-1', makeUser('tech-1')), ForbiddenException);
});

test('Technician may retrieve their own team-member detail', async () => {
  const { controller } = makeController({ technician: true, permissions: ['team_members.read'] });
  assert.deepEqual(await controller.findOne('tech-1', makeUser('tech-1')), { id: 'tech-1', name: 'Tech One' });
});

test('Technician list returns empty when the own TeamMember facade row is missing', async () => {
  const { controller, calls } = makeController({ technician: true, permissions: ['team_members.read'], missingSelf: true });
  assert.deepEqual(await controller.findAll(makeUser('tech-1')), []);
  assert.deepEqual(calls, [{ method: 'findByUserId', id: 'tech-1' }]);
});

test('Technician with an effective team_members.update permission retains broad list and detail access', async () => {
  const { controller, calls } = makeController({ technician: true, permissions: ['team_members.read', 'team_members.update'] });
  assert.equal((await controller.findAll(makeUser('manager-1')) as unknown[]).length, 2);
  assert.deepEqual(await controller.findOne('other-1', makeUser('manager-1')), { id: 'other-1', name: 'Other Person' });
  assert.equal(calls.some((call) => call.method === 'findAll'), true);
});

test('management user with team_members.read retains the existing broad directory read', async () => {
  const { controller, calls } = makeController({ technician: false, permissions: ['team_members.read'] });
  assert.equal((await controller.findAll(makeUser('manager-1')) as unknown[]).length, 2);
  assert.deepEqual(await controller.findOne('other-1', makeUser('manager-1')), { id: 'other-1', name: 'Other Person' });
  assert.equal(calls.some((call) => call.method === 'findAll'), true);
});

test('Technician with a scope-incompatible team_members.update grant remains self-scoped', async () => {
  const options = { technician: true, permissions: ['team_members.read', 'team_members.update'], scope: 'field_only' };
  const { controller, calls } = makeController(options);
  assert.deepEqual(await controller.findAll(makeUser('tech-1')), [{ id: 'tech-1', name: 'Tech One' }]);
  await assert.rejects(() => controller.findOne('other-1', makeUser('tech-1')), ForbiddenException);
  assert.equal(calls.some((call) => call.method === 'findAll' || (call.method === 'findOne' && call.id === 'other-1')), false);
});

test('Viewer (non-Technician, non-Staff) read-permission behavior remains unchanged', async () => {
  const { controller } = makeController({ technician: false, staff: false });
  assert.equal((await controller.findAll(makeUser('viewer-1')) as unknown[]).length, 2);
  assert.deepEqual(await controller.findOne('other-1', makeUser('viewer-1')), { id: 'other-1', name: 'Other Person' });
});

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 4] Before this round, only isTechnician() was checked here, so a
// Staff-role holder (role description: "Create/read access on OWN
// operational records") who was not also a Technician fell through to the
// unrestricted path below -- getting every employee's PII via GET
// /team-members, despite Staff's own documented self-service-only design.
test('Staff (non-Technician) team-member list contains only their own person record', async () => {
  const { controller, calls } = makeController({ staff: true, permissions: ['team_members.read'] });
  assert.deepEqual(await controller.findAll(makeUser('tech-1')), [{ id: 'tech-1', name: 'Tech One' }]);
  assert.deepEqual(calls, [{ method: 'findByUserId', id: 'tech-1' }]);
});

test('Staff (non-Technician) cannot retrieve another team-member detail by changing the path ID', async () => {
  const { controller } = makeController({ staff: true, permissions: ['team_members.read'] });
  await assert.rejects(() => controller.findOne('other-1', makeUser('tech-1')), ForbiddenException);
});

test('Staff with an effective team_members.update permission (multi-role) retains broad list and detail access', async () => {
  const { controller, calls } = makeController({ staff: true, permissions: ['team_members.read', 'team_members.update'] });
  assert.equal((await controller.findAll(makeUser('manager-1')) as unknown[]).length, 2);
  assert.equal(calls.some((call) => call.method === 'findAll'), true);
});

test('team-member read handlers remain guarded by team_members.read', () => {
  assert.equal(Reflect.getMetadata(PERMISSION_KEY, TeamMemberController.prototype.findAll), 'team_members.read');
  assert.equal(Reflect.getMetadata(PERMISSION_KEY, TeamMemberController.prototype.findOne), 'team_members.read');
});
