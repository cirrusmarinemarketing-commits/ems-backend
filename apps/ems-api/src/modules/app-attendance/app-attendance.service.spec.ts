import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FindManyOptions } from 'typeorm';
import { AppAttendanceService } from './app-attendance.service';
import type { DeviceScan } from '../device-scans/entities/device-scan.entity';

// claude_prompt.txt (v140 -- Implement Self-Service My Scans API;
// v143 -- Backend API Integration: Work Date Filtering & Overtime
// Exposure): this repo's existing node:test convention -- a plain fake
// repository that records every `FindManyOptions` passed to `.find()`,
// no real database connection, no mocking library (same shape as
// attendance.service.spec.ts / clock.service.spec.ts). `AppAttendanceService`'s
// other two constructor dependencies (`dataSource`, `deviceScansService`)
// are never read by `getMyScans()`, so they are passed as inert
// stand-ins. `find()` here optionally returns caller-supplied `rows` (new
// this round) so the overtime-passthrough tests (§B) can assert on what
// the service actually returns, not just what it queried with -- every
// other test still uses the default empty array, unaffected.
class FakeDeviceScanRepo {
  calls: FindManyOptions<DeviceScan>[] = [];
  rows: DeviceScan[] = [];

  async find(opts: FindManyOptions<DeviceScan> = {}): Promise<DeviceScan[]> {
    this.calls.push(opts);
    return this.rows;
  }
}

// claude_prompt.txt (v151 -- Storage Authorization + Attendance Photo
// Integration): the two new constructor dependencies (`storageService`,
// `configService`), as plain fakes -- same "inert stand-in unless a test
// actually exercises it" convention as `dataSource`/`deviceScansService`
// above. `storageOverrides` lets §5.6/§5.2-focused tests below supply real
// behavior (parseStorageKey/exists/config) without affecting the
// `getMyScans` tests above, which never touch either dependency.
function makeService(storageOverrides: Partial<FakeStorageService> = {}, configValues: Record<string, string> = {}) {
  const repo = new FakeDeviceScanRepo();
  const storageService: FakeStorageService = {
    parseStorageKey: () => null,
    exists: async () => false,
    ...storageOverrides,
  };
  const configService = { get: (key: string) => configValues[key] };
  const service = new AppAttendanceService(repo as never, {} as never, {} as never, storageService as never, configService as never);
  return { service, repo };
}

interface FakeStorageService {
  parseStorageKey: (key: string) => { category: string; employeeId: string } | null;
  exists: (key: string) => Promise<boolean>;
}

// --- Identity / record scope (Phase 5 / Phase 6 §C -- unchanged behavior,
// re-verified fresh this round against the current source) -----------------

test('getMyScans: scopes the query to the supplied userId via teamMemberId (the hr.device_scans.user_id column)', async () => {
  const { service, repo } = makeService();
  await service.getMyScans('user-1');
  const where = repo.calls[0].where as { teamMemberId: string };
  assert.equal(where.teamMemberId, 'user-1');
});

test('getMyScans: always filters counted = true', async () => {
  const { service, repo } = makeService();
  await service.getMyScans('user-1');
  const where = repo.calls[0].where as { counted: boolean };
  assert.equal(where.counted, true);
});

test('getMyScans: records belonging to another user are never returned -- the query is scoped to exactly one userId', async () => {
  const { service, repo } = makeService();
  await service.getMyScans('user-1', { from: '2026-11-01' });
  const where = repo.calls[0].where as { teamMemberId: string };
  assert.equal(where.teamMemberId, 'user-1');
  assert.notEqual(where.teamMemberId, 'user-2');
});

// --- Ordering / pagination / response shape (Phase 5 / Phase 6 §D --
// unchanged behavior) ---------------------------------------------------

test('getMyScans: ordering is scannedAt DESC, id DESC -- a stable, deterministic secondary key', async () => {
  const { service, repo } = makeService();
  await service.getMyScans('user-1');
  assert.deepEqual(repo.calls[0].order, { scannedAt: 'DESC', id: 'DESC' });
});

test('getMyScans: no parameters preserves unbounded behavior (no skip/take)', async () => {
  const { service, repo } = makeService();
  await service.getMyScans('user-1');
  assert.equal(repo.calls[0].skip, undefined);
  assert.equal(repo.calls[0].take, undefined);
});

test('getMyScans: pagination applies the correct skip and take', async () => {
  const { service, repo } = makeService();
  await service.getMyScans('user-1', { page: 2, limit: 50 });
  assert.equal(repo.calls[0].skip, 50);
  assert.equal(repo.calls[0].take, 50);
});

test('getMyScans: page defaults to 1 when limit is supplied without page', async () => {
  const { service, repo } = makeService();
  await service.getMyScans('user-1', { limit: 50 });
  assert.equal(repo.calls[0].skip, 0);
});

test('getMyScans: no pagination (skip/take) is applied when limit is omitted, even with from/to present', async () => {
  const { service, repo } = makeService();
  await service.getMyScans('user-1', { from: '2026-11-01', to: '2026-11-30' });
  assert.equal(repo.calls[0].skip, undefined);
  assert.equal(repo.calls[0].take, undefined);
});

test('getMyScans: page without limit is rejected (400), before any repository call', async () => {
  const { BadRequestException } = await import('@nestjs/common');
  const { service, repo } = makeService();
  await assert.rejects(() => service.getMyScans('user-1', { page: 2 }), BadRequestException);
  assert.equal(repo.calls.length, 0);
});

// --- §A: Work Date Filtering (v143 -- changed this round from
// scanned_at to work_date) ----------------------------------------------

test('getMyScans: no date parameters produce no workDate condition at all', async () => {
  const { service, repo } = makeService();
  await service.getMyScans('user-1', {});
  const where = repo.calls[0].where as { workDate?: unknown };
  assert.equal(where.workDate, undefined);
});

test('getMyScans: both from and to use an inclusive Between on the plain work_date column, not a timestamp boundary', async () => {
  const { service, repo } = makeService();
  await service.getMyScans('user-1', { from: '2026-11-01', to: '2026-11-30' });
  const where = repo.calls[0].where as { workDate: { type: string; value: unknown } };
  assert.equal(where.workDate.type, 'between');
  assert.deepEqual(where.workDate.value, ['2026-11-01', '2026-11-30']);
});

test('getMyScans: from-only uses an inclusive >= comparison on work_date', async () => {
  const { service, repo } = makeService();
  await service.getMyScans('user-1', { from: '2026-11-01' });
  const where = repo.calls[0].where as { workDate: { type: string; value: unknown } };
  assert.equal(where.workDate.type, 'moreThanOrEqual');
  assert.equal(where.workDate.value, '2026-11-01');
});

test('getMyScans: to-only uses an inclusive <= comparison on work_date', async () => {
  const { service, repo } = makeService();
  await service.getMyScans('user-1', { to: '2026-11-30' });
  const where = repo.calls[0].where as { workDate: { type: string; value: unknown } };
  assert.equal(where.workDate.type, 'lessThanOrEqual');
  assert.equal(where.workDate.value, '2026-11-30');
});

test('getMyScans: a reversed date range (from > to) is rejected (400), not silently empty -- unchanged validation', async () => {
  const { BadRequestException } = await import('@nestjs/common');
  const { service } = makeService();
  await assert.rejects(() => service.getMyScans('user-1', { from: '2026-11-30', to: '2026-11-01' }), BadRequestException);
});

test('getMyScans: a record whose scannedAt calendar date differs from its workDate is still selected by workDate, not scannedAt', async () => {
  // claude_prompt.txt Phase 6 §A: a late-night scan (scannedAt on the 2nd)
  // attributed to the 1st's work_date -- the where clause itself must be
  // built from `workDate`, independent of whatever `scannedAt` holds. The
  // fake repo doesn't filter in-memory (it just records the query), so
  // this asserts on the query shape -- the thing that actually determines
  // which rows a real database would select.
  const { service, repo } = makeService();
  await service.getMyScans('user-1', { from: '2026-11-01', to: '2026-11-01' });
  const where = repo.calls[0].where as { workDate: { type: string; value: unknown } };
  assert.equal(where.workDate.type, 'between');
  assert.deepEqual(where.workDate.value, ['2026-11-01', '2026-11-01']);
  assert.equal('scannedAt' in where, false, 'the where clause must not filter on scannedAt at all');
});

// --- §B: Overtime Response (v143 -- new this round) ----------------------

function scanRow(overrides: Partial<DeviceScan>): DeviceScan {
  return {
    id: 'scan-1',
    deviceId: 'APP',
    machineNo: 1000,
    deviceUserCode: '1',
    teamMemberId: 'user-1',
    scannedAt: new Date('2026-11-02T11:00:00Z'),
    receivedAt: new Date('2026-11-02T11:00:00Z'),
    workDate: '2026-11-02',
    windowCode: 'leave',
    counted: true,
    notCountedReason: null,
    flag: null,
    lateMinutes: null,
    earlyLeaveMinutes: null,
    createdAt: new Date('2026-11-02T11:00:00Z'),
    source: 'app',
    clientRequestId: null,
    latitude: null,
    longitude: null,
    accuracy: null,
    overTime: null,
    ...overrides,
  } as DeviceScan;
}

test('getMyScans: a leave record with over_time = 30 is returned with overTime: 30', async () => {
  const { service, repo } = makeService();
  repo.rows = [scanRow({ overTime: 30 })];
  const result = await service.getMyScans('user-1');
  assert.equal(result[0].overTime, 30);
});

test('getMyScans: a leave record with over_time = 60 is returned with overTime: 60', async () => {
  const { service, repo } = makeService();
  repo.rows = [scanRow({ overTime: 60 })];
  const result = await service.getMyScans('user-1');
  assert.equal(result[0].overTime, 60);
});

test('getMyScans: a record with over_time = NULL returns overTime: null, never coerced to 0', async () => {
  const { service, repo } = makeService();
  repo.rows = [scanRow({ overTime: null })];
  const result = await service.getMyScans('user-1');
  assert.equal(result[0].overTime, null);
});

test('getMyScans: a non-leave record preserves its stored NULL overTime value', async () => {
  const { service, repo } = makeService();
  repo.rows = [scanRow({ windowCode: 'morning_in', overTime: null })];
  const result = await service.getMyScans('user-1');
  assert.equal(result[0].windowCode, 'morning_in');
  assert.equal(result[0].overTime, null);
});

test('getMyScans: existing lateMinutes and earlyLeaveMinutes are returned unchanged alongside overTime', async () => {
  const { service, repo } = makeService();
  repo.rows = [scanRow({ lateMinutes: 12, earlyLeaveMinutes: 7, overTime: 15 })];
  const result = await service.getMyScans('user-1');
  assert.equal(result[0].lateMinutes, 12);
  assert.equal(result[0].earlyLeaveMinutes, 7);
  assert.equal(result[0].overTime, 15);
});

// --- §D (continued): multiple records / APP + fingerprint ----------------

test('getMyScans: multiple records on the same work date are all returned, not collapsed', async () => {
  const { service, repo } = makeService();
  repo.rows = [
    scanRow({ id: 'a', windowCode: 'morning_in', overTime: null }),
    scanRow({ id: 'b', windowCode: 'leave', overTime: 30 }),
  ];
  const result = await service.getMyScans('user-1', { from: '2026-11-02', to: '2026-11-02' });
  assert.equal(result.length, 2);
  assert.deepEqual(result.map((r) => r.id).sort(), ['a', 'b']);
});

// --- claude_prompt.txt (v151 §5.2/§5.6) -- attendance photo key
// validation. `resolveAttendancePhotoKey`/`isPhotoEnforcementEnabled` are
// private (called only from inside submitEvent's own transaction, which
// this codebase's existing test convention does not unit-test at all --
// see app-attendance.controller.spec.ts's own header comment: "submitEvent
// ... already had no spec file"). Exercised directly via a cast, same as
// any other private-method unit test -- this validates the business rule
// in isolation without needing a fake DataSource.transaction()/query-
// builder harness this codebase has no precedent for anywhere. ----------

function callResolvePhotoKey(
  service: AppAttendanceService,
  userId: string,
  key: string | undefined,
): Promise<string | null> {
  return (service as unknown as { resolveAttendancePhotoKey(u: string, k: string | undefined): Promise<string | null> }).resolveAttendancePhotoKey(userId, key);
}

test('resolveAttendancePhotoKey: no key, enforcement disabled (default) -> accepted, returns null', async () => {
  const { service } = makeService();
  const result = await callResolvePhotoKey(service, 'user-1', undefined);
  assert.equal(result, null);
});

test('resolveAttendancePhotoKey: no key, enforcement enabled -> rejected', async () => {
  const { service } = makeService({}, { APP_ATTENDANCE_REQUIRE_PHOTO: 'true' });
  await assert.rejects(() => callResolvePhotoKey(service, 'user-1', undefined));
});

test('resolveAttendancePhotoKey: malformed key (parseStorageKey returns null) -> rejected (400)', async () => {
  const { BadRequestException } = await import('@nestjs/common');
  const { service } = makeService({ parseStorageKey: () => null });
  await assert.rejects(
    () => callResolvePhotoKey(service, 'user-1', 'not-a-real-key'),
    BadRequestException,
  );
});

test('resolveAttendancePhotoKey: wrong category -> rejected (403)', async () => {
  const { ForbiddenException } = await import('@nestjs/common');
  const { service } = makeService({
    parseStorageKey: () => ({ category: 'job-checkin', employeeId: 'user-1' }),
  });
  await assert.rejects(
    () => callResolvePhotoKey(service, 'user-1', 'job-checkin/user-1/2026-11-01/x.jpg'),
    ForbiddenException,
  );
});

test('resolveAttendancePhotoKey: key belongs to a different employee -> rejected (403), never accepted', async () => {
  const { ForbiddenException } = await import('@nestjs/common');
  const { service } = makeService({
    parseStorageKey: () => ({ category: 'attendance', employeeId: 'user-2' }),
  });
  await assert.rejects(
    () => callResolvePhotoKey(service, 'user-1', 'attendance/user-2/2026-11-01/x.jpg'),
    ForbiddenException,
  );
});

test('resolveAttendancePhotoKey: well-formed, own, correct-category key that was never actually uploaded -> rejected (400)', async () => {
  const { BadRequestException } = await import('@nestjs/common');
  const { service } = makeService({
    parseStorageKey: () => ({ category: 'attendance', employeeId: 'user-1' }),
    exists: async () => false,
  });
  await assert.rejects(
    () => callResolvePhotoKey(service, 'user-1', 'attendance/user-1/2026-11-01/x.jpg'),
    BadRequestException,
  );
});

test('resolveAttendancePhotoKey: valid own attendance-category key that exists -> accepted, returned unchanged', async () => {
  const { service } = makeService({
    parseStorageKey: () => ({ category: 'attendance', employeeId: 'user-1' }),
    exists: async () => true,
  });
  const result = await callResolvePhotoKey(service, 'user-1', 'attendance/user-1/2026-11-01/x.jpg');
  assert.equal(result, 'attendance/user-1/2026-11-01/x.jpg');
});

test('getMyScans: APP-sourced and fingerprint-sourced records are both returned with their own overTime', async () => {
  const { service, repo } = makeService();
  repo.rows = [
    scanRow({ id: 'app-row', source: 'app', overTime: 30 }),
    scanRow({ id: 'fp-row', source: 'fingerprint', overTime: 60 }),
  ];
  const result = await service.getMyScans('user-1');
  const appRow = result.find((r) => r.id === 'app-row')!;
  const fpRow = result.find((r) => r.id === 'fp-row')!;
  assert.equal(appRow.source, 'app');
  assert.equal(appRow.overTime, 30);
  assert.equal(fpRow.source, 'fingerprint');
  assert.equal(fpRow.overTime, 60);
});
