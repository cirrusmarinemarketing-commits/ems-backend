import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Reflector } from '@nestjs/core';
import { ForbiddenException } from '@nestjs/common';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { PERMISSION_KEY } from '../../auth/decorators/require-permission.decorator';
import { RequisitionsController } from './requisitions.controller';
import type { RequisitionsService } from './requisitions.service';

// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirement 3.1 item 6: "Add @RequirePermission to approve and reject
// endpoints." Same technique as this codebase's own precedent,
// low-stock-alerts-controller-guard.spec.ts -- PermissionGuard.
// canActivate() reads @RequirePermission's metadata via
// `reflector.get(PERMISSION_KEY, context.getHandler())`, HANDLER ONLY
// (confirmed by reading permission.guard.ts directly), so this proves the
// decorator is readable off the REAL, bound controller methods by a REAL
// Reflector, and that the REAL PermissionGuard actually rejects/allows
// through them -- not merely asserted in a comment.

const controller = new RequisitionsController({} as unknown as RequisitionsService);
const reflector = new Reflector();

function unboundHandler(name: string): unknown {
  return (controller.constructor.prototype as Record<string, unknown>)[name];
}

test("approve(): carries 'requisitions.approve' directly on its own handler metadata", () => {
  const value = reflector.get<string | undefined>(PERMISSION_KEY, unboundHandler('approve') as never);
  assert.equal(value, 'requisitions.approve');
});

test("reject(): carries 'requisitions.reject' directly on its own handler metadata", () => {
  const value = reflector.get<string | undefined>(PERMISSION_KEY, unboundHandler('reject') as never);
  assert.equal(value, 'requisitions.reject');
});

test('end-to-end: PermissionGuard rejects a caller without requisitions.approve, for the real approve() route', async () => {
  const permissionsService = {
    assertPermission: async () => {
      throw new ForbiddenException('Missing permission: requisitions.approve', { errorCode: 'PERMISSION_DENIED' });
    },
  };
  const guard = new PermissionGuard(reflector, permissionsService as never);
  const context = {
    getHandler: () => unboundHandler('approve'),
    switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1' } }) }),
  } as unknown as Parameters<PermissionGuard['canActivate']>[0];

  await assert.rejects(() => guard.canActivate(context), ForbiddenException);
});

test('end-to-end: PermissionGuard allows a caller who holds requisitions.approve, for the real approve() route', async () => {
  const seen: { userId: string; code: string }[] = [];
  const permissionsService = {
    assertPermission: async (userId: string, code: string) => {
      seen.push({ userId, code });
    },
  };
  const guard = new PermissionGuard(reflector, permissionsService as never);
  const context = {
    getHandler: () => unboundHandler('approve'),
    switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1' } }) }),
  } as unknown as Parameters<PermissionGuard['canActivate']>[0];

  assert.equal(await guard.canActivate(context), true);
  assert.deepEqual(seen, [{ userId: 'u1', code: 'requisitions.approve' }]);
});

test('end-to-end: PermissionGuard rejects a caller without requisitions.reject, for the real reject() route', async () => {
  const permissionsService = {
    assertPermission: async () => {
      throw new ForbiddenException('Missing permission: requisitions.reject', { errorCode: 'PERMISSION_DENIED' });
    },
  };
  const guard = new PermissionGuard(reflector, permissionsService as never);
  const context = {
    getHandler: () => unboundHandler('reject'),
    switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1' } }) }),
  } as unknown as Parameters<PermissionGuard['canActivate']>[0];

  await assert.rejects(() => guard.canActivate(context), ForbiddenException);
});

test('end-to-end: PermissionGuard allows a caller who holds requisitions.reject, for the real reject() route', async () => {
  const seen: { userId: string; code: string }[] = [];
  const permissionsService = {
    assertPermission: async (userId: string, code: string) => {
      seen.push({ userId, code });
    },
  };
  const guard = new PermissionGuard(reflector, permissionsService as never);
  const context = {
    getHandler: () => unboundHandler('reject'),
    switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1' } }) }),
  } as unknown as Parameters<PermissionGuard['canActivate']>[0];

  assert.equal(await guard.canActivate(context), true);
  assert.deepEqual(seen, [{ userId: 'u1', code: 'requisitions.reject' }]);
});

test('approve and reject require DIFFERENT permission codes -- holding one does not imply the other', () => {
  const approveCode = reflector.get<string | undefined>(PERMISSION_KEY, unboundHandler('approve') as never);
  const rejectCode = reflector.get<string | undefined>(PERMISSION_KEY, unboundHandler('reject') as never);
  assert.notEqual(approveCode, rejectCode);
});
