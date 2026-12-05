import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Reflector } from '@nestjs/core';
import { ForbiddenException } from '@nestjs/common';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { PERMISSION_KEY } from '../../auth/decorators/require-permission.decorator';
import { LowStockAlertsController } from './low-stock-alerts.controller';
import type { LowStockAlertsService } from './low-stock-alerts.service';

// claude_prompt.txt ("v235", "§7 API Implementation", "Protect all
// endpoints with inventory.alerts.manage" / "§13.9 RBAC protection works
// using the new permission"): PermissionGuard.canActivate() reads
// @RequirePermission's metadata via
// `this.reflector.get(PERMISSION_KEY, context.getHandler())` -- HANDLER
// ONLY, confirmed by reading permission.guard.ts directly, NOT
// `getAllAndOverride` with a class-level fallback. A @RequirePermission
// placed at the controller-class level (an earlier draft of this
// controller did exactly this) would therefore be silently invisible to
// this guard -- every route would appear gated in the source but would
// actually accept any authenticated user unconditionally, regardless of
// permission. This file empirically proves the ACTUAL, current
// decorator placement (repeated per-method, matching every sibling
// controller's own convention) is readable by a real Reflector against
// the real bound controller methods, and that the real PermissionGuard
// correctly rejects/allows through those exact methods -- not merely
// asserted in a code comment.
const controller = new LowStockAlertsController({} as unknown as LowStockAlertsService);
const reflector = new Reflector();

const routes: { name: string; handler: () => unknown }[] = [
  { name: 'listRecipients', handler: controller.listRecipients.bind(controller) },
  { name: 'createRecipient', handler: controller.createRecipient.bind(controller) },
  { name: 'updateRecipient', handler: controller.updateRecipient.bind(controller) },
  { name: 'getSettings', handler: controller.getSettings.bind(controller) },
  { name: 'updateSettings', handler: controller.updateSettings.bind(controller) },
  { name: 'listCurrentLowStockItems', handler: controller.listCurrentLowStockItems.bind(controller) },
  { name: 'listLogs', handler: controller.listLogs.bind(controller) },
  { name: 'sendManual', handler: controller.sendManual.bind(controller) },
  { name: 'getStatus', handler: controller.getStatus.bind(controller) },
];

for (const route of routes) {
  test(`${route.name}(): a real Reflector reads 'inventory.alerts.manage' directly off this method's own metadata`, () => {
    // Reflector.get() reads metadata off the exact function reference
    // passed in -- using the controller prototype's own (unbound)
    // method, matching how Nest's real request pipeline resolves
    // context.getHandler() for an instance method.
    const unbound = (controller.constructor.prototype as Record<string, unknown>)[route.name];
    const value = reflector.get<string | undefined>(PERMISSION_KEY, unbound as never);
    assert.equal(value, 'inventory.alerts.manage', `${route.name} must carry the permission requirement directly on its own handler`);
  });
}

test('end-to-end: PermissionGuard rejects a caller without the permission, for a real route on this real controller', async () => {
  const permissionsService = {
    assertPermission: async () => {
      throw new ForbiddenException('Missing permission: inventory.alerts.manage', { errorCode: 'PERMISSION_DENIED' });
    },
  };
  const guard = new PermissionGuard(reflector, permissionsService as never);
  const context = {
    getHandler: () => (controller.constructor.prototype as Record<string, unknown>)['listRecipients'],
    switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1' } }) }),
  } as unknown as Parameters<PermissionGuard['canActivate']>[0];

  await assert.rejects(() => guard.canActivate(context), ForbiddenException);
});

test('end-to-end: PermissionGuard allows a caller who holds the permission, for a real route on this real controller', async () => {
  const seen: { userId: string; code: string }[] = [];
  const permissionsService = {
    assertPermission: async (userId: string, code: string) => {
      seen.push({ userId, code });
    },
  };
  const guard = new PermissionGuard(reflector, permissionsService as never);
  const context = {
    getHandler: () => (controller.constructor.prototype as Record<string, unknown>)['sendManual'],
    switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1' } }) }),
  } as unknown as Parameters<PermissionGuard['canActivate']>[0];

  assert.equal(await guard.canActivate(context), true);
  assert.deepEqual(seen, [{ userId: 'u1', code: 'inventory.alerts.manage' }]);
});
