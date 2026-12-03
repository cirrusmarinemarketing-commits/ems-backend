import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERMISSION_KEY } from '../../auth/decorators/require-permission.decorator';
import { StockAdjustmentsController } from './stock-adjustments.controller';

// [v229 -- Complete Stock Adjustment Authorization and Lifecycle
// Security Remediation] Before this round, all five routes carried only
// JwtAuthGuard -- no PermissionGuard, no @RequirePermission anywhere.
// Permission enforcement itself lives in the shared, already-tested
// PermissionGuard/PermissionsService (not re-tested here); this file
// regression-locks the one thing specific to this controller: that the
// correct permission code is actually declared on each route via
// @RequirePermission, the same convention this codebase already
// established for exactly this kind of change (see e.g.
// auth.controller.spec.ts's "getUserById() now requires user_access.read"
// test). Real-database role-grant verification (who actually holds each
// code) lives in the v229 report and the migration itself, not here.
test('findAll() (list) requires stock_adjustments.read', () => {
  assert.equal(Reflect.getMetadata(PERMISSION_KEY, StockAdjustmentsController.prototype.findAll), 'stock_adjustments.read');
});

test('findOne() (detail) requires stock_adjustments.read', () => {
  assert.equal(Reflect.getMetadata(PERMISSION_KEY, StockAdjustmentsController.prototype.findOne), 'stock_adjustments.read');
});

test('create() requires stock_adjustments.create', () => {
  assert.equal(Reflect.getMetadata(PERMISSION_KEY, StockAdjustmentsController.prototype.create), 'stock_adjustments.create');
});

test('approve() requires stock_adjustments.approve', () => {
  assert.equal(Reflect.getMetadata(PERMISSION_KEY, StockAdjustmentsController.prototype.approve), 'stock_adjustments.approve');
});

test('reject() requires stock_adjustments.approve (no separate reject-only code exists anywhere in this codebase)', () => {
  assert.equal(Reflect.getMetadata(PERMISSION_KEY, StockAdjustmentsController.prototype.reject), 'stock_adjustments.approve');
});

// lot-lines-search is explicitly out of this round's five-route scope
// (a create-form lookup helper, not a Stock Adjustment record) -- this
// just documents that it was a deliberate choice, not an oversight.
test('searchLotLines() (create-form lookup helper) deliberately carries no permission requirement, out of this round\'s five-route scope', () => {
  assert.equal(Reflect.getMetadata(PERMISSION_KEY, StockAdjustmentsController.prototype.searchLotLines), undefined);
});
