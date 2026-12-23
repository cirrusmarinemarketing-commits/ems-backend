import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { TechnicianReportService } from './technician-reports.service';
import { toBangkokDateKey, daysBetweenBangkokDateKeys } from '../../common/bangkok-time.util';

// claude_prompt.txt ("Implement Office Daily Report enhancements"): unit
// tests for backdated Office Report submission (workDate), the attendance
// validation now running against the requested date instead of always
// today, and the photos-on-create fix. Harness shape matches this
// module's own existing technician-reports-labor-rate.spec.ts precedent
// (plain node:test fakes, no mocking library, no Nest DI container).
//
// Dates are computed RELATIVE to the real "today in Bangkok" via the same
// toBangkokDateKey/daysBetweenBangkokDateKeys utilities the service itself
// uses, rather than hardcoded calendar dates -- these tests must keep
// passing on any day they happen to run, not just the day they were
// written.

const TODAY_KEY = toBangkokDateKey(new Date());

function shiftKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d) + deltaDays * 86_400_000);
  return shifted.toISOString().slice(0, 10);
}

type AttendanceFixture = Record<string, { check_in_at: Date | null; check_out_at: Date | null } | undefined>;

function makeService(attendanceByDate: AttendanceFixture, technicianOverrides: Record<string, unknown> = {}) {
  let saved: Record<string, unknown> | null = null;
  const queryLog: { sql: string; params: unknown[] }[] = [];
  const repository = {
    manager: { query: async () => [] },
    findOne: async () => null,
    create: (value: Record<string, unknown>) => value,
    save: async (value: Record<string, unknown>) => {
      saved = value;
      return value;
    },
  };
  const teamMemberService = {
    findOne: async () => ({ id: 'tech-1', name: 'Office Worker', accessScope: 'office_only', hourlyCostRate: null, ...technicianOverrides }),
  };
  const dataSource = {
    query: async (sql: string, params: unknown[]) => {
      queryLog.push({ sql, params });
      if (sql.includes('FROM hr.attendance_records')) {
        const dateKey = params[1] as string;
        const row = attendanceByDate[dateKey];
        return row ? [row] : [];
      }
      return [];
    },
  };
  const service = new TechnicianReportService(
    repository as never,
    teamMemberService as never,
    {} as never,
    { findAsOf: async () => null } as never,
    dataSource as never,
  );
  return { service, getSaved: () => saved, getQueryLog: () => queryLog };
}

function baseDto(overrides: Record<string, unknown> = {}) {
  return { workDescription: 'did office things', ...overrides } as never;
}

// --- Date boundary tests ---------------------------------------------

test('omitted workDate defaults to today -- attendance is looked up for today\'s own key', async () => {
  const checkIn = new Date('2026-01-01T01:00:00Z');
  const checkOut = new Date('2026-01-01T09:00:00Z');
  const { service, getQueryLog } = makeService({ [TODAY_KEY]: { check_in_at: checkIn, check_out_at: checkOut } });

  await service.create('tech-1', 'creator-1', baseDto());

  const attendanceQuery = getQueryLog().find((q) => q.sql.includes('hr.attendance_records'));
  assert.equal(attendanceQuery?.params[1], TODAY_KEY);
});

test('workDate exactly 7 days ago is allowed (the inclusive edge of the lookback window)', async () => {
  const sevenDaysAgo = shiftKey(TODAY_KEY, -7);
  const checkIn = new Date('2026-01-01T01:00:00Z');
  const checkOut = new Date('2026-01-01T09:00:00Z');
  const { service, getSaved } = makeService({ [sevenDaysAgo]: { check_in_at: checkIn, check_out_at: checkOut } });

  await service.create('tech-1', 'creator-1', baseDto({ workDate: sevenDaysAgo }));

  assert.ok(getSaved(), 'the report must have been created, not rejected');
});

test('workDate 8 days ago is rejected -- one day past the allowed window', async () => {
  const eightDaysAgo = shiftKey(TODAY_KEY, -8);
  const { service, getQueryLog } = makeService({});

  await assert.rejects(
    () => service.create('tech-1', 'creator-1', baseDto({ workDate: eightDaysAgo })),
    (err: unknown) => err instanceof BadRequestException && /more than 7 days before/.test((err as BadRequestException).message),
  );
  assert.equal(getQueryLog().length, 0, 'the attendance lookup must never run once the date range is already rejected');
});

test('a future workDate is rejected', async () => {
  const tomorrow = shiftKey(TODAY_KEY, 1);
  const { service, getQueryLog } = makeService({});

  await assert.rejects(
    () => service.create('tech-1', 'creator-1', baseDto({ workDate: tomorrow })),
    (err: unknown) => err instanceof BadRequestException && /cannot be in the future/.test((err as BadRequestException).message),
  );
  assert.equal(getQueryLog().length, 0);
});

test('a shape-valid but calendar-invalid workDate (e.g. February 30) is rejected', async () => {
  const { service, getQueryLog } = makeService({});

  await assert.rejects(
    () => service.create('tech-1', 'creator-1', baseDto({ workDate: '2026-02-30' })),
    (err: unknown) => err instanceof BadRequestException && /not a real calendar date/.test((err as BadRequestException).message),
  );
  assert.equal(getQueryLog().length, 0);
});

// --- Attendance validated against the REQUESTED date, not always today --

test('attendance is validated against the requested workDate, not today -- succeeds even when TODAY has no attendance row at all', async () => {
  const threeDaysAgo = shiftKey(TODAY_KEY, -3);
  const checkIn = new Date('2026-01-01T01:00:00Z');
  const checkOut = new Date('2026-01-01T09:00:00Z');
  // Deliberately no entry for TODAY_KEY at all -- if the old hardcoded-
  // to-today behavior regressed back in, this would throw instead of
  // succeeding.
  const { service, getSaved } = makeService({ [threeDaysAgo]: { check_in_at: checkIn, check_out_at: checkOut } });

  await service.create('tech-1', 'creator-1', baseDto({ workDate: threeDaysAgo }));

  const saved = getSaved();
  assert.ok(saved);
  assert.equal((saved!.startTime as Date).getTime(), checkIn.getTime());
  assert.equal((saved!.endTime as Date).getTime(), checkOut.getTime());
});

test('a missing check-out on the requested (backdated) date is rejected with a date-specific message', async () => {
  const twoDaysAgo = shiftKey(TODAY_KEY, -2);
  const { service } = makeService({ [twoDaysAgo]: { check_in_at: new Date(), check_out_at: null } });

  await assert.rejects(
    () => service.create('tech-1', 'creator-1', baseDto({ workDate: twoDaysAgo })),
    (err: unknown) => err instanceof ConflictException && err.message.includes(twoDaysAgo) && !/for today/.test(err.message),
  );
});

test('preserved requirement: both check-in and check-out must exist for today\'s own (default) submission, same generic message as before', async () => {
  const { service } = makeService({ [TODAY_KEY]: { check_in_at: new Date(), check_out_at: null } });

  await assert.rejects(
    () => service.create('tech-1', 'creator-1', baseDto()),
    (err: unknown) => err instanceof ConflictException && /clock in and clock out for today/.test(err.message),
  );
});

// --- date field semantics preserved ------------------------------------

test('the report\'s own `date` column stays the creation timestamp ("now"), not the backdated workDate', async () => {
  const fourDaysAgo = shiftKey(TODAY_KEY, -4);
  const checkIn = new Date('2026-01-01T01:00:00Z');
  const checkOut = new Date('2026-01-01T09:00:00Z');
  const { service, getSaved } = makeService({ [fourDaysAgo]: { check_in_at: checkIn, check_out_at: checkOut } });

  const before = Date.now();
  await service.create('tech-1', 'creator-1', baseDto({ workDate: fourDaysAgo }));
  const after = Date.now();

  const saved = getSaved();
  const savedDateMs = (saved!.date as Date).getTime();
  assert.ok(savedDateMs >= before && savedDateMs <= after, '`date` must be "now" (creation time), unaffected by workDate');
  assert.notEqual(toBangkokDateKey(saved!.date as Date), fourDaysAgo, '`date` must NOT have been backdated to workDate');
});

// --- photo persistence ---------------------------------------------------

test('photos submitted on Office report creation are now persisted, not discarded', async () => {
  const checkIn = new Date('2026-01-01T01:00:00Z');
  const checkOut = new Date('2026-01-01T09:00:00Z');
  const { service, getSaved } = makeService({ [TODAY_KEY]: { check_in_at: checkIn, check_out_at: checkOut } });

  await service.create('tech-1', 'creator-1', baseDto({ photos: [{ url: 'https://api.example/storage/files/report/photo.jpg' }] }));

  assert.deepEqual(getSaved()!.photos, [{ url: 'https://api.example/storage/files/report/photo.jpg' }]);
});

test('omitted photos on an Office report still default to an empty array, not undefined', async () => {
  const checkIn = new Date('2026-01-01T01:00:00Z');
  const checkOut = new Date('2026-01-01T09:00:00Z');
  const { service, getSaved } = makeService({ [TODAY_KEY]: { check_in_at: checkIn, check_out_at: checkOut } });

  await service.create('tech-1', 'creator-1', baseDto());

  assert.deepEqual(getSaved()!.photos, []);
});

// Sanity check on the test helper itself.
test('shiftKey helper matches daysBetweenBangkokDateKeys for a 7-day shift', () => {
  const shifted = shiftKey(TODAY_KEY, -7);
  assert.equal(daysBetweenBangkokDateKeys(TODAY_KEY, shifted), -7);
});

test('a missing attendance 409 carries the stable OFFICE_REPORT_ATTENDANCE_REQUIRED errorCode', async () => {
  const { service } = makeService({ [TODAY_KEY]: { check_in_at: new Date(), check_out_at: null } });

  await assert.rejects(
    () => service.create('tech-1', 'creator-1', baseDto()),
    (err: unknown) => {
      const response = (err as ConflictException).getResponse() as { errorCode?: string };
      return err instanceof ConflictException && response.errorCode === 'OFFICE_REPORT_ATTENDANCE_REQUIRED';
    },
  );
});

test('a check-out earlier than the check-in is treated as missing attendance', async () => {
  const { service } = makeService({
    [TODAY_KEY]: { check_in_at: new Date('2026-01-01T09:00:00Z'), check_out_at: new Date('2026-01-01T01:00:00Z') },
  });

  await assert.rejects(
    () => service.create('tech-1', 'creator-1', baseDto()),
    (err: unknown) => err instanceof ConflictException,
  );
});

test('the attendance lookup also reads device scans, so app/fingerprint scans count', async () => {
  const { service, getQueryLog } = makeService({
    [TODAY_KEY]: { check_in_at: new Date('2026-01-01T01:00:00Z'), check_out_at: new Date('2026-01-01T09:00:00Z') },
  });

  await service.create('tech-1', 'creator-1', baseDto());

  const sql = getQueryLog().map((q) => q.sql).join(' ');
  assert.ok(sql.includes('hr.device_scans') && sql.includes('hr.attendance_windows'));
});
