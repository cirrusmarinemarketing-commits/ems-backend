import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UnauthorizedException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { PERMISSION_KEY } from '../../auth/decorators/require-permission.decorator';
import { UnitController } from './units.controller';
import type { UnitService } from './units.service';

const reflector = new Reflector();
const controller = new UnitController({
  findAll: async () => [{ id: 'unit-1', name: 'Each', abbreviation: 'ea', isActive: true }],
} as unknown as UnitService);
const prototype = controller.constructor.prototype as Record<string, unknown>;

function guardsFor(method: string): unknown[] {
  return reflector.get<unknown[]>(GUARDS_METADATA, prototype[method] as Function) ?? [];
}

function makeContext(authorization: string | undefined) {
  const request: { headers: Record<string, string | undefined>; user?: unknown } = {
    headers: { authorization },
  };
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as Parameters<JwtAuthGuard['canActivate']>[0];
  return { context, request };
}

function makeJwtGuard() {
  const jwtService = { verifyAsync: async () => ({ sub: 'user-without-inventory-read' }) } as never;
  const userRepository = {
    findOne: async () => ({ id: 'user-without-inventory-read' }),
    manager: {
      getRepository: () => ({ findOne: async () => ({ isActive: true, sessionsInvalidatedAt: null }) }),
    },
  } as never;
  return new JwtAuthGuard(jwtService, userRepository);
}

test('GET list uses JWT authentication only and has no inventory.read permission metadata', async () => {
  const method = prototype.findAll as Function;
  assert.deepEqual(guardsFor('findAll'), [JwtAuthGuard]);
  assert.equal(reflector.get<string | undefined>(PERMISSION_KEY, method), undefined);

  const { context, request } = makeContext('Bearer valid-token');
  assert.equal(await makeJwtGuard().canActivate(context), true);
  assert.deepEqual(request.user, { id: 'user-without-inventory-read' });
  assert.deepEqual(await controller.findAll(), [
    { id: 'unit-1', name: 'Each', abbreviation: 'ea', isActive: true },
  ]);
});

test('GET list still rejects a request without authentication', async () => {
  const { context } = makeContext(undefined);
  await assert.rejects(() => makeJwtGuard().canActivate(context), UnauthorizedException);
});

for (const method of ['create', 'update', 'remove']) {
  test(`${method}() retains JWT authentication and inventory.update permission`, () => {
    assert.deepEqual(guardsFor(method), [JwtAuthGuard, PermissionGuard]);
    assert.equal(reflector.get<string>(PERMISSION_KEY, prototype[method] as Function), 'inventory.update');
  });
}
