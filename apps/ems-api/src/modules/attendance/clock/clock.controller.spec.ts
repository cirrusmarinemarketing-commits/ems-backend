import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ClockAttendanceController } from './clock.controller';
import type { ClockAttendanceService } from './clock.service';
import type { PermissionsService } from '../../auth/permissions.service';
import type { User } from '../../user-access/entities/user.entity';
import { QueryAttendanceDto } from '../dto/query-attendance.dto';

// claude_prompt.txt (v129 -- Fix Attendance Clock Status Authorization):
// this repo's existing node:test convention (plain fakes, no mocking
// library, no NestJS TestingModule/DI container) -- same shape as
// permission.guard.spec.ts. Only `status()`'s own new authorization
// branch is exercised here; findAll/findOne/checkIn/checkOut are
// untouched by this round and already had no spec file to extend.

function makeUser(id: string): User {
  return { id } as User;
}

function makeController(opts: { lastEvent?: unknown; elevated: boolean }) {
  const service = {
    findLastEvent: async (_employeeId: string) => opts.lastEvent ?? null,
  } as unknown as ClockAttendanceService;

  const permissionsService = {
    getPermissionCodesForUser: async () =>
      new Set(opts.elevated ? ['attendance.read', 'attendance.update'] : ['attendance.read']),
  } as unknown as PermissionsService;

  return new ClockAttendanceController(service, permissionsService);
}

test('status: an ordinary (non-elevated) employee can query their own status', async () => {
  const controller = makeController({ elevated: false, lastEvent: { clockType: 'clock_in' } });
  const result = await controller.status('user-1', makeUser('user-1'));
  assert.deepEqual(result, { clockedIn: true, lastEvent: { clockType: 'clock_in' } });
});

test('status: an ordinary (non-elevated) employee cannot query another employee\'s status', async () => {
  const controller = makeController({ elevated: false });
  await assert.rejects(
    () => controller.status('other-user', makeUser('user-1')),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.match((err as ForbiddenException).message, /only view your own attendance status/);
      return true;
    },
  );
});

test('status: an elevated user (holds attendance.update) can query another employee\'s status', async () => {
  const controller = makeController({ elevated: true, lastEvent: { clockType: 'clock_out' } });
  const result = await controller.status('other-user', makeUser('manager-1'));
  assert.deepEqual(result, { clockedIn: false, lastEvent: { clockType: 'clock_out' } });
});

test('status: a missing employeeId is rejected the same way as before this fix (unchanged behavior)', async () => {
  const controller = makeController({ elevated: false });
  await assert.rejects(
    () => controller.status('', makeUser('user-1')),
    (err: unknown) => {
      assert.ok(err instanceof NotFoundException);
      return true;
    },
  );
});

test('status: an elevated user querying their own id is still allowed (not a self-only regression)', async () => {
  const controller = makeController({ elevated: true, lastEvent: null });
  const result = await controller.status('manager-1', makeUser('manager-1'));
  assert.deepEqual(result, { clockedIn: false, lastEvent: null });
});

// claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
// Filtering & Opt-in Pagination §6.3): findAll()'s own authorization
// behavior -- unchanged by this round, but never had its own test before
// (only status() did, from v129). A separate fake-controller factory from
// `makeController` above since findAll() needs `findAll`/`findForEmployee`
// faked, not `findLastEvent` -- status()'s own tests above are untouched.

function query(fields: Partial<QueryAttendanceDto> = {}): QueryAttendanceDto {
  return Object.assign(new QueryAttendanceDto(), fields);
}

function makeFindAllController(opts: { elevated: boolean }) {
  const calls: { method: 'findAll' | 'findForEmployee'; employeeId?: string; options: unknown }[] = [];
  const service = {
    findAll: async (options?: unknown) => {
      calls.push({ method: 'findAll', options });
      return [];
    },
    findForEmployee: async (employeeId: string, options?: unknown) => {
      calls.push({ method: 'findForEmployee', employeeId, options });
      return [];
    },
  } as unknown as ClockAttendanceService;

  const permissionsService = {
    getPermissionCodesForUser: async () =>
      new Set(opts.elevated ? ['attendance.read', 'attendance.update'] : ['attendance.read']),
  } as unknown as PermissionsService;

  return { controller: new ClockAttendanceController(service, permissionsService), calls };
}

test('findAll: an ordinary user retrieves only their own events', async () => {
  const { controller, calls } = makeFindAllController({ elevated: false });
  await controller.findAll(query(), makeUser('user-1'));
  assert.deepEqual(calls, [{ method: 'findForEmployee', employeeId: 'user-1', options: { from: undefined, to: undefined, page: undefined, limit: undefined } }]);
});

test('findAll: an ordinary user supplying another employeeId remains restricted to their own events', async () => {
  const { controller, calls } = makeFindAllController({ elevated: false });
  await controller.findAll(query({ employeeId: 'other-user' }), makeUser('user-1'));
  assert.equal(calls[0].method, 'findForEmployee');
  assert.equal(calls[0].employeeId, 'user-1', 'the supplied employeeId must be ignored, never trusted');
});

test('findAll: an elevated user retrieves a specific employee\'s events', async () => {
  const { controller, calls } = makeFindAllController({ elevated: true });
  await controller.findAll(query({ employeeId: 'other-user' }), makeUser('manager-1'));
  assert.equal(calls[0].method, 'findForEmployee');
  assert.equal(calls[0].employeeId, 'other-user');
});

test('findAll: an elevated user omitting employeeId retrieves all permitted events', async () => {
  const { controller, calls } = makeFindAllController({ elevated: true });
  await controller.findAll(query(), makeUser('manager-1'));
  assert.equal(calls[0].method, 'findAll', 'omitted employeeId must call the unscoped findAll(), not findForEmployee()');
});

test('findAll: page without limit is rejected with 400 before any service call', async () => {
  const { controller, calls } = makeFindAllController({ elevated: false });
  const { BadRequestException } = await import('@nestjs/common');
  await assert.rejects(() => controller.findAll(query({ page: 2 }), makeUser('user-1')), BadRequestException);
  assert.equal(calls.length, 0);
});
