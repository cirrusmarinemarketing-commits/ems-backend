import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AppAttendanceController } from './app-attendance.controller';
import type { AppAttendanceService } from './app-attendance.service';
import type { User } from '../user-access/entities/user.entity';
import { QueryMyScansDto } from './dto/query-my-scans.dto';
import { PERMISSION_KEY } from '../auth/decorators/require-permission.decorator';

// claude_prompt.txt (v140 -- Implement Self-Service My Scans API): this
// repo's existing node:test convention (plain fakes, no NestJS
// TestingModule/DI container) -- same shape as clock.controller.spec.ts.
// Only `getMyScans()` is exercised here; `submitEvent`/`getStatus`/
// `resolvePendingCheckout` are untouched by this round and already had no
// spec file. `import 'reflect-metadata'` is required at the top of this
// file specifically (not needed by the service spec) because the
// metadata test below reads decorator metadata (`@RequirePermission`)
// directly via `Reflect.getMetadata` -- NestJS's own decorators rely on
// that polyfill being loaded in-process.

function makeUser(id: string): User {
  return { id } as User;
}

function query(fields: Partial<QueryMyScansDto> = {}): QueryMyScansDto {
  return Object.assign(new QueryMyScansDto(), fields);
}

function makeController() {
  const calls: { userId: string; options: unknown }[] = [];
  const service = {
    getMyScans: async (userId: string, options?: unknown) => {
      calls.push({ userId, options });
      return [];
    },
  } as unknown as AppAttendanceService;

  return { controller: new AppAttendanceController(service), calls };
}

test("getMyScans: the authenticated user's id (from @CurrentUser()) is passed to the service", async () => {
  const { controller, calls } = makeController();
  await controller.getMyScans(query(), makeUser('user-1'));
  assert.equal(calls[0].userId, 'user-1');
});

test('getMyScans: a different authenticated caller yields a differently scoped call -- never a shared/fixed identity', async () => {
  const { controller, calls } = makeController();
  await controller.getMyScans(query(), makeUser('user-2'));
  assert.equal(calls[0].userId, 'user-2');
  assert.notEqual(calls[0].userId, 'user-1');
});

test('getMyScans: optional query parameters are forwarded to the service alongside the authenticated userId', async () => {
  const { controller, calls } = makeController();
  await controller.getMyScans(query({ from: '2026-11-01', to: '2026-11-30', page: 1, limit: 20 }), makeUser('user-1'));
  assert.equal(calls[0].userId, 'user-1');
  assert.deepEqual(calls[0].options, { from: '2026-11-01', to: '2026-11-30', page: 1, limit: 20 });
});

test('getMyScans: QueryMyScansDto carries no employeeId/userId field for a client to ever supply', () => {
  // claude_prompt.txt requirement #6 ("No user ID supplied by the client
  // can override the authenticated identity"): verified structurally --
  // there is no property on this DTO (nor a parameter on the controller
  // method) through which a client-supplied identity could even reach the
  // service, regardless of what the request body/query string contains.
  // Combined with this backend's global `forbidNonWhitelisted: true`
  // ValidationPipe (main.ts), an actual client-sent `employeeId`/`userId`
  // on this route is rejected with 400 before the controller method is
  // ever invoked -- not something a unit test of the method itself can
  // observe, since the pipe runs upstream of it.
  const dto = query({ from: '2026-11-01' });
  assert.deepEqual(Object.keys(dto).sort(), ['from']);
});

test('getMyScans: requires the attendance.read permission, not the elevated device_scans.read', () => {
  const metadata = Reflect.getMetadata(PERMISSION_KEY, AppAttendanceController.prototype.getMyScans);
  assert.equal(metadata, 'attendance.read');
});
