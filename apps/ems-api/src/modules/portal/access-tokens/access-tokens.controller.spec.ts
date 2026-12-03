import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { ClientAccessTokenController } from './access-tokens.controller';
import type { ClientAccessTokenService } from './access-tokens.service';
import type { PermissionsService } from '../../auth/permissions.service';
import type { User } from '../../user-access/entities/user.entity';

// [Complete EMS Backend Security Audit, claude_prompt.txt v225 --
// Finding 2] Before this round, findAll()/findOne() returned the raw
// `token` field (the entire client-portal authentication mechanism) to
// any portal.read holder, including Staff and Viewer. Redacted unless
// the caller holds `portal.update`, the one portal.* code that
// separates Owner/Admin/Manager/Accountant from everyone else.
function makeUser(id: string): User { return { id } as User; }

function makeController(grantedCodes: string[], options: { scope?: string } = {}) {
  const rows = [
    { id: 'tok-1', token: 'super-secret-1', label: 'Client A' },
    { id: 'tok-2', token: 'super-secret-2', label: 'Client B' },
  ];
  const service = {
    findAll: async () => rows,
    findOne: async (id: string) => rows.find((r) => r.id === id) ?? null,
  } as unknown as ClientAccessTokenService;
  const permissions = {
    getPermissionCodesForUser: async () => new Set(grantedCodes),
    assertPermission: async () => {
      if (grantedCodes.includes('portal.update') && options.scope === 'field_only') {
        throw new ForbiddenException('portal.update is outside the account access scope');
      }
    },
  } as unknown as PermissionsService;
  const Controller = ClientAccessTokenController as any;
  return new Controller(service, permissions);
}

test('a Staff caller (portal.read only) sees redacted tokens in the list', async () => {
  const controller = makeController(['portal.read']);
  const result = await controller.findAll(makeUser('staff-1')) as { token: string }[];
  assert.ok(result.every((r) => r.token === '[redacted]'));
});

test('a Staff caller sees a redacted token on detail too', async () => {
  const controller = makeController(['portal.read']);
  const result = await controller.findOne('tok-1', makeUser('staff-1'));
  assert.equal((result as { token: string }).token, '[redacted]');
});

test('an Admin/Manager caller (portal.update) sees the real token value', async () => {
  const controller = makeController(['portal.read', 'portal.update']);
  const list = await controller.findAll(makeUser('admin-1')) as { token: string }[];
  assert.equal(list[0].token, 'super-secret-1');
  const one = await controller.findOne('tok-2', makeUser('admin-1'));
  assert.equal((one as { token: string }).token, 'super-secret-2');
});

test('a caller with a scope-incompatible portal.update grant still sees redacted tokens', async () => {
  const controller = makeController(['portal.read', 'portal.update'], { scope: 'field_only' });
  const result = await controller.findAll(makeUser('odd-1')) as { token: string }[];
  assert.ok(result.every((r) => r.token === '[redacted]'));
});
