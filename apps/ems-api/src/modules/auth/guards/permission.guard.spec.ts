import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { PermissionGuard } from './permission.guard';

// Implement -- Quotation Permissions & Accepted Immutability: the guard's
// own composed permission-code + access-scope logic was extracted into
// PermissionsService.assertPermission (see permissions.service.spec.ts for
// the full access-scope matrix this guard used to own directly), so
// controller-level and service-level authorization share one
// implementation. This file now only tests that the guard (a) is a no-op
// when no @RequirePermission decorator is present, (b) rejects with no
// authenticated user before ever consulting assertPermission, and (c)
// delegates to assertPermission otherwise and propagates whatever it does.
// Fakes `Reflector`/`PermissionsService` directly -- this repo's existing
// node:test convention (plain fakes, no mocking library, no DI container).
function makeContext(userId: string | undefined) {
  return {
    getHandler: () => ({}),
    switchToHttp: () => ({ getRequest: () => (userId ? { user: { id: userId } } : {}) }),
  } as unknown as Parameters<PermissionGuard['canActivate']>[0];
}

function makeGuard(opts: { required?: string; assertPermission?: (userId: string, code: string) => Promise<void> }) {
  const reflector = { get: () => opts.required } as unknown as ConstructorParameters<typeof PermissionGuard>[0];
  const permissionsService = {
    assertPermission: opts.assertPermission ?? (async () => {}),
  } as unknown as ConstructorParameters<typeof PermissionGuard>[1];
  return new PermissionGuard(reflector, permissionsService);
}

test('no @RequirePermission on the handler -- always allowed, assertPermission never even called', async () => {
  let called = false;
  const guard = makeGuard({
    required: undefined,
    assertPermission: async () => {
      called = true;
    },
  });
  assert.equal(await guard.canActivate(makeContext('u1')), true);
  assert.equal(called, false);
});

test('no authenticated user -- rejected before assertPermission is ever called', async () => {
  let called = false;
  const guard = makeGuard({
    required: 'sales.update',
    assertPermission: async () => {
      called = true;
    },
  });
  await assert.rejects(() => guard.canActivate(makeContext(undefined)), ForbiddenException);
  assert.equal(called, false);
});

test('delegates to assertPermission with the decorator value and the authenticated user id', async () => {
  const seen: { userId: string; code: string }[] = [];
  const guard = makeGuard({
    required: 'sales.update',
    assertPermission: async (userId, code) => {
      seen.push({ userId, code });
    },
  });
  assert.equal(await guard.canActivate(makeContext('u1')), true);
  assert.deepEqual(seen, [{ userId: 'u1', code: 'sales.update' }]);
});

test('propagates whatever assertPermission throws', async () => {
  const guard = makeGuard({
    required: 'sales.update',
    assertPermission: async () => {
      throw new ForbiddenException('Missing permission: sales.update', { errorCode: 'PERMISSION_DENIED' });
    },
  });
  await assert.rejects(() => guard.canActivate(makeContext('u1')), ForbiddenException);
});
