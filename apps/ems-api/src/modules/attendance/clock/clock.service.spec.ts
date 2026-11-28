import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FindManyOptions } from 'typeorm';
import { ClockAttendanceService } from './clock.service';
import type { ClockAttendance } from './entities/clock-attendance.entity';
import { bangkokDateBounds } from '../../../common/bangkok-time.util';

// claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
// Filtering & Opt-in Pagination §6.4): same fake-repository convention as
// attendance.service.spec.ts -- records every `FindManyOptions` passed to
// `.find()` for direct inspection, no real database connection. Only
// `clockAttendanceRepository` is exercised by `findAll`/`findForEmployee`
// (the two methods this round touches) -- the other three constructor
// dependencies (`attendanceRecordRepository`, `workSessionRepository`,
// `workingScheduleService`) are never called by either method, so they
// are passed as empty stand-ins, not faithfully faked.
class FakeClockAttendanceRepo {
  calls: FindManyOptions<ClockAttendance>[] = [];
  manager = { query: async () => [] as { id: string; name: string }[] };

  async find(opts: FindManyOptions<ClockAttendance> = {}): Promise<ClockAttendance[]> {
    this.calls.push(opts);
    return [];
  }
}

function makeService() {
  const repo = new FakeClockAttendanceRepo();
  const service = new ClockAttendanceService(repo as never, {} as never, {} as never, {} as never);
  return { service, repo };
}

test('findAll: no parameters preserves unbounded, unfiltered behavior', async () => {
  const { service, repo } = makeService();
  await service.findAll();
  assert.deepEqual(repo.calls[0].where, {});
  assert.equal(repo.calls[0].skip, undefined);
  assert.equal(repo.calls[0].take, undefined);
});

// claude_prompt.txt (v135 -- Exclusive Bangkok Date Boundary Hardening):
// the upper boundary is now exclusive (`timestamp < the day after "to"
// begins`), not `bangkokDateBounds(to).end`'s old inclusive-but-
// millisecond-limited value -- a JavaScript `Date` cannot represent the
// PostgreSQL microsecond precision that boundary was never structurally
// safe against (v134 audit). These tests verify the query operator and
// the exclusive boundary instant itself, not a `.999500`-type timestamp
// (which no JavaScript `Date` can represent, so no test claims to insert
// or compare one).

test('findAll: from only uses an inclusive Bangkok start boundary (moreThanOrEqual)', async () => {
  const { service, repo } = makeService();
  await service.findAll({ from: '2026-11-01' });
  const where = repo.calls[0].where as unknown as { timestamp: { type: string; value: Date } };
  assert.equal(where.timestamp.type, 'moreThanOrEqual');
  assert.deepEqual(where.timestamp.value, bangkokDateBounds('2026-11-01').start);
});

test('findAll: to only uses an exclusive upper boundary (lessThan) at the start of the following Bangkok day', async () => {
  const { service, repo } = makeService();
  await service.findAll({ to: '2026-11-30' });
  const where = repo.calls[0].where as unknown as { timestamp: { type: string; value: Date } };
  assert.equal(where.timestamp.type, 'lessThan');
  assert.deepEqual(where.timestamp.value, bangkokDateBounds('2026-12-01').start);
  assert.equal(where.timestamp.value.toISOString(), '2026-11-30T17:00:00.000Z', 'start of the NEXT Bangkok day (+07:00), expressed in UTC');
});

test('findAll: both from and to produce an inclusive-start/exclusive-end And() condition, not Between()', async () => {
  const { service, repo } = makeService();
  await service.findAll({ from: '2026-11-01', to: '2026-11-30' });
  const where = repo.calls[0].where as unknown as { timestamp: { type: string; value: [{ type: string; value: Date }, { type: string; value: Date }] } };
  assert.equal(where.timestamp.type, 'and');
  const [lower, upper] = where.timestamp.value;
  assert.equal(lower.type, 'moreThanOrEqual');
  assert.deepEqual(lower.value, bangkokDateBounds('2026-11-01').start);
  assert.equal(upper.type, 'lessThan');
  assert.deepEqual(upper.value, bangkokDateBounds('2026-12-01').start);
});

test('findAll: no date parameters produce no timestamp condition at all', async () => {
  const { service, repo } = makeService();
  await service.findAll({});
  assert.deepEqual(repo.calls[0].where, {});
});

test('findAll: month-end rollover -- to=2026-11-30 produces an exclusive boundary at 2026-12-01 start', async () => {
  const { service, repo } = makeService();
  await service.findAll({ to: '2026-11-30' });
  const where = repo.calls[0].where as unknown as { timestamp: { value: Date } };
  assert.deepEqual(where.timestamp.value, bangkokDateBounds('2026-12-01').start);
});

test('findAll: year-end rollover -- to=2026-12-31 produces an exclusive boundary at 2027-01-01 start', async () => {
  const { service, repo } = makeService();
  await service.findAll({ to: '2026-12-31' });
  const where = repo.calls[0].where as unknown as { timestamp: { value: Date } };
  assert.deepEqual(where.timestamp.value, bangkokDateBounds('2027-01-01').start);
});

test('findAll: pagination applies the correct skip and take', async () => {
  const { service, repo } = makeService();
  await service.findAll({ page: 2, limit: 50 });
  assert.equal(repo.calls[0].skip, 50);
  assert.equal(repo.calls[0].take, 50);
});

test('findAll: page defaults to 1 when limit is supplied without page', async () => {
  const { service, repo } = makeService();
  await service.findAll({ limit: 50 });
  assert.equal(repo.calls[0].skip, 0);
});

test('findAll: no pagination is applied when limit is omitted', async () => {
  const { service, repo } = makeService();
  await service.findAll({ from: '2026-11-01' });
  assert.equal(repo.calls[0].skip, undefined);
  assert.equal(repo.calls[0].take, undefined);
});

test('findAll: ordering is timestamp DESC, id DESC -- a stable, deterministic secondary key', async () => {
  const { service, repo } = makeService();
  await service.findAll();
  assert.deepEqual(repo.calls[0].order, { timestamp: 'DESC', id: 'DESC' });
});

test('findForEmployee: userId combines with date filters in the same where clause', async () => {
  const { service, repo } = makeService();
  await service.findForEmployee('user-1', { from: '2026-11-01' });
  const where = repo.calls[0].where as unknown as { userId: string; timestamp: { type: string } };
  assert.equal(where.userId, 'user-1');
  assert.equal(where.timestamp.type, 'moreThanOrEqual');
});

test('findForEmployee: no date parameters preserves the existing unbounded per-employee query', async () => {
  const { service, repo } = makeService();
  await service.findForEmployee('user-1');
  assert.deepEqual(repo.calls[0].where, { userId: 'user-1' });
});

test('findAll: a reversed date range (from > to) is rejected (400), not silently empty', async () => {
  const { BadRequestException } = await import('@nestjs/common');
  const { service } = makeService();
  await assert.rejects(() => service.findAll({ from: '2026-11-30', to: '2026-11-01' }), BadRequestException);
});
