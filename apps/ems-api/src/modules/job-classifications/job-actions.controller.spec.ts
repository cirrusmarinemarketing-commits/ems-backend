import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { PERMISSION_KEY } from '../auth/decorators/require-permission.decorator';
import { JobActionsController } from './job-actions.controller';
import type { JobActionsService } from './job-actions.service';

// Mirrors job-systems.controller.spec.ts exactly.

const reflector = new Reflector();
const controller = new JobActionsController({} as unknown as JobActionsService);
const prototype = controller.constructor.prototype as Record<string, unknown>;

function guardsFor(method: string): unknown[] {
  return reflector.get<unknown[]>(GUARDS_METADATA, prototype[method] as Function) ?? [];
}

function permissionFor(method: string): string | undefined {
  return reflector.get<string | undefined>(PERMISSION_KEY, prototype[method] as Function);
}

const expected: Record<string, string> = {
  findAll: 'work_orders.read',
  findOne: 'work_orders.read',
  create: 'work_orders.create',
  update: 'work_orders.update',
  activate: 'work_orders.update',
  deactivate: 'work_orders.update',
};

for (const [method, code] of Object.entries(expected)) {
  test(`${method}() requires JwtAuthGuard + PermissionGuard and '${code}'`, () => {
    assert.deepEqual(guardsFor(method), [JwtAuthGuard, PermissionGuard]);
    assert.equal(permissionFor(method), code);
  });
}
