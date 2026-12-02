import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { AttendanceRecordController } from './attendance.controller';
import type { AttendanceRecordService } from './attendance.service';
import type { PermissionsService } from '../auth/permissions.service';
import type { User } from '../user-access/entities/user.entity';
import { QueryAttendanceDto } from './dto/query-attendance.dto';

// claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
// Filtering & Opt-in Pagination §6.2): this repo's existing node:test
// convention (plain fakes, no NestJS TestingModule/DI container), same
// shape as clock.controller.spec.ts (v129) -- GET /attendance had no spec
// file at all before this round.

function makeUser(id: string): User {
  return { id } as User;
}

function query(fields: Partial<QueryAttendanceDto> = {}): QueryAttendanceDto {
  return Object.assign(new QueryAttendanceDto(), fields);
}

function makeController(opts: { elevated: boolean; records?: unknown[] }) {
  const calls: { employeeId?: string; options: unknown }[] = [];
  const service = {
    findAll: async (employeeId?: string, options?: unknown) => {
      calls.push({ employeeId, options });
      return opts.records ?? [];
    },
  } as unknown as AttendanceRecordService;

  const permissionsService = {
    getPermissionCodesForUser: async () =>
      new Set(opts.elevated ? ['attendance.read', 'attendance.update'] : ['attendance.read']),
    assertPermissionOrTechnician: async () => {},
  } as unknown as PermissionsService;

  return { controller: new AttendanceRecordController(service, permissionsService), calls };
}

test('findAll: an ordinary user retrieves only their own records', async () => {
  const { controller, calls } = makeController({ elevated: false });
  await controller.findAll(query(), makeUser('user-1'));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].employeeId, 'user-1');
});

test('findAll: an ordinary user supplying another employeeId is still restricted to their own records', async () => {
  const { controller, calls } = makeController({ elevated: false });
  await controller.findAll(query({ employeeId: 'other-user' }), makeUser('user-1'));
  assert.equal(calls[0].employeeId, 'user-1', 'the supplied employeeId must be ignored, never trusted');
});

test('findAll: an elevated user retrieves a specific employee\'s records', async () => {
  const { controller, calls } = makeController({ elevated: true });
  await controller.findAll(query({ employeeId: 'other-user' }), makeUser('manager-1'));
  assert.equal(calls[0].employeeId, 'other-user');
});

test('findAll: an elevated user omitting employeeId retrieves all permitted records', async () => {
  const { controller, calls } = makeController({ elevated: true });
  await controller.findAll(query(), makeUser('manager-1'));
  assert.equal(calls[0].employeeId, undefined);
});

test('findAll: date/pagination options are passed through to the service unchanged', async () => {
  const { controller, calls } = makeController({ elevated: false });
  await controller.findAll(query({ from: '2026-11-01', to: '2026-11-30', limit: 50 }), makeUser('user-1'));
  assert.deepEqual(calls[0].options, { from: '2026-11-01', to: '2026-11-30', page: undefined, limit: 50 });
});

test('findAll: page without limit is rejected with 400 before any service call', async () => {
  const { controller, calls } = makeController({ elevated: false });
  await assert.rejects(() => controller.findAll(query({ page: 2 }), makeUser('user-1')), BadRequestException);
  assert.equal(calls.length, 0, 'the service must never be called for a rejected request');
});

test('findAll: a reversed date range is rejected with 400 before any service call', async () => {
  const { controller, calls } = makeController({ elevated: false });
  await assert.rejects(
    () => controller.findAll(query({ from: '2026-11-30', to: '2026-11-01' }), makeUser('user-1')),
    BadRequestException,
  );
  assert.equal(calls.length, 0);
});

test('findAll: no parameters at all preserves today\'s unbounded, unpaginated call shape', async () => {
  const { controller, calls } = makeController({ elevated: true });
  await controller.findAll(query(), makeUser('manager-1'));
  assert.deepEqual(calls[0].options, { from: undefined, to: undefined, page: undefined, limit: undefined });
});
