import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FindManyOptions } from 'typeorm';
import { AttendanceRecordService } from './attendance.service';
import type { AttendanceRecord } from './entities/attendance-record.entity';

// claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
// Filtering & Opt-in Pagination §6.4): this repo's existing node:test
// convention -- a plain fake repository that records every `FindManyOptions`
// object passed to `.find()` for direct inspection, rather than
// simulating real TypeORM/Postgres query execution (no database
// connection is made, per the task's own restriction). `manager.query`
// is faked to return no rows -- `attachUserNames()`'s own batch lookup is
// exercised but not the subject of these tests.
class FakeAttendanceRecordRepo {
  calls: FindManyOptions<AttendanceRecord>[] = [];
  manager = { query: async () => [] as { id: string; name: string }[] };

  async find(opts: FindManyOptions<AttendanceRecord> = {}): Promise<AttendanceRecord[]> {
    this.calls.push(opts);
    return [];
  }
}

function makeService() {
  const repo = new FakeAttendanceRecordRepo();
  const service = new AttendanceRecordService(repo as never);
  return { service, repo };
}

test('findAll: no parameters preserves unbounded, unfiltered behavior', async () => {
  const { service, repo } = makeService();
  await service.findAll();
  assert.deepEqual(repo.calls[0].where, {});
  assert.equal(repo.calls[0].skip, undefined);
  assert.equal(repo.calls[0].take, undefined);
});

test('findAll: date filtering with both boundaries uses an inclusive Between on the plain date column', async () => {
  const { service, repo } = makeService();
  await service.findAll(undefined, { from: '2026-11-01', to: '2026-11-30' });
  const where = repo.calls[0].where as { date: { type: string; value: unknown } };
  assert.equal(where.date.type, 'between');
  assert.deepEqual(where.date.value, ['2026-11-01', '2026-11-30']);
});

test('findAll: filtering with only from uses an open-ended >= comparison', async () => {
  const { service, repo } = makeService();
  await service.findAll(undefined, { from: '2026-11-01' });
  const where = repo.calls[0].where as { date: { type: string; value: unknown } };
  assert.equal(where.date.type, 'moreThanOrEqual');
  assert.equal(where.date.value, '2026-11-01');
});

test('findAll: filtering with only to uses an open-ended <= comparison', async () => {
  const { service, repo } = makeService();
  await service.findAll(undefined, { to: '2026-11-30' });
  const where = repo.calls[0].where as { date: { type: string; value: unknown } };
  assert.equal(where.date.type, 'lessThanOrEqual');
  assert.equal(where.date.value, '2026-11-30');
});

test('findAll: pagination applies the correct skip and take', async () => {
  const { service, repo } = makeService();
  await service.findAll(undefined, { page: 3, limit: 25 });
  assert.equal(repo.calls[0].skip, 50);
  assert.equal(repo.calls[0].take, 25);
});

test('findAll: page defaults to 1 when limit is supplied without page', async () => {
  const { service, repo } = makeService();
  await service.findAll(undefined, { limit: 25 });
  assert.equal(repo.calls[0].skip, 0);
  assert.equal(repo.calls[0].take, 25);
});

test('findAll: no pagination (skip/take) is applied when limit is omitted, even with from/to present', async () => {
  const { service, repo } = makeService();
  await service.findAll(undefined, { from: '2026-11-01', to: '2026-11-30' });
  assert.equal(repo.calls[0].skip, undefined);
  assert.equal(repo.calls[0].take, undefined);
});

test('findAll: ordering is date DESC, id DESC -- a stable, deterministic secondary key', async () => {
  const { service, repo } = makeService();
  await service.findAll();
  assert.deepEqual(repo.calls[0].order, { date: 'DESC', id: 'DESC' });
});

test('findAll: employeeId still combines with date filters in the same where clause', async () => {
  const { service, repo } = makeService();
  await service.findAll('user-1', { from: '2026-11-01' });
  const where = repo.calls[0].where as { employeeId: string; date: { type: string } };
  assert.equal(where.employeeId, 'user-1');
  assert.equal(where.date.type, 'moreThanOrEqual');
});

test('findAll: a reversed date range (from > to) is rejected (400), not silently empty', async () => {
  const { BadRequestException } = await import('@nestjs/common');
  const { service } = makeService();
  await assert.rejects(() => service.findAll(undefined, { from: '2026-11-30', to: '2026-11-01' }), BadRequestException);
});
