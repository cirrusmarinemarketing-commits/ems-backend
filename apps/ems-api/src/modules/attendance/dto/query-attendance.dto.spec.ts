import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from 'class-validator';
import { BadRequestException } from '@nestjs/common';
import { QueryAttendanceDto, assertValidAttendanceQuery } from './query-attendance.dto';

// claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
// Filtering & Opt-in Pagination §6.1): same pattern
// team-members.service.spec.ts's own "CreateTeamMemberDto validation"
// tests already use -- `Object.assign(new Dto(), {...})` + `validate()`,
// not `plainToInstance` (the `@Type(() => Number)` transform step is a
// ValidationPipe/plainToInstance concern, not exercised by `validate()`
// on a directly-constructed instance; `page`/`limit` below are assigned
// as real numbers, matching how they'd arrive post-transform).

function dto(fields: Partial<QueryAttendanceDto>): QueryAttendanceDto {
  return Object.assign(new QueryAttendanceDto(), fields);
}

test('QueryAttendanceDto: valid from and to pass', async () => {
  const errors = await validate(dto({ from: '2026-11-01', to: '2026-11-30' }));
  assert.deepEqual(errors, []);
});

test('QueryAttendanceDto: only from is valid', async () => {
  const errors = await validate(dto({ from: '2026-11-01' }));
  assert.deepEqual(errors, []);
});

test('QueryAttendanceDto: only to is valid', async () => {
  const errors = await validate(dto({ to: '2026-11-30' }));
  assert.deepEqual(errors, []);
});

test('QueryAttendanceDto: invalid date format is rejected', async () => {
  const errors = await validate(dto({ from: '01-11-2026' }));
  assert.ok(errors.some((e) => e.property === 'from'));
});

test('QueryAttendanceDto: calendar-invalid date (2026-02-30) is rejected, not just regex-accepted', async () => {
  const errors = await validate(dto({ from: '2026-02-30' }));
  assert.ok(errors.some((e) => e.property === 'from'));
});

test('QueryAttendanceDto: page zero or negative is rejected', async () => {
  assert.ok((await validate(dto({ page: 0, limit: 50 }))).some((e) => e.property === 'page'));
  assert.ok((await validate(dto({ page: -1, limit: 50 }))).some((e) => e.property === 'page'));
});

test('QueryAttendanceDto: non-integer page is rejected', async () => {
  const errors = await validate(dto({ page: 1.5, limit: 50 }));
  assert.ok(errors.some((e) => e.property === 'page'));
});

test('QueryAttendanceDto: limit zero is rejected', async () => {
  const errors = await validate(dto({ limit: 0 }));
  assert.ok(errors.some((e) => e.property === 'limit'));
});

test('QueryAttendanceDto: limit above 200 is rejected', async () => {
  const errors = await validate(dto({ limit: 201 }));
  assert.ok(errors.some((e) => e.property === 'limit'));
});

test('QueryAttendanceDto: limit of exactly 200 is valid', async () => {
  const errors = await validate(dto({ limit: 200 }));
  assert.deepEqual(errors.filter((e) => e.property === 'limit'), []);
});

// --- assertValidAttendanceQuery: the cross-field rules no single
// decorator can express ---

test('assertValidAttendanceQuery: page without limit is rejected (400)', () => {
  assert.throws(() => assertValidAttendanceQuery(dto({ page: 2 })), BadRequestException);
});

test('assertValidAttendanceQuery: limit without page is accepted (no throw)', () => {
  assert.doesNotThrow(() => assertValidAttendanceQuery(dto({ limit: 50 })));
});

test('assertValidAttendanceQuery: page and limit together are accepted', () => {
  assert.doesNotThrow(() => assertValidAttendanceQuery(dto({ page: 2, limit: 50 })));
});

test('assertValidAttendanceQuery: no parameters at all are accepted (preserves unbounded behavior)', () => {
  assert.doesNotThrow(() => assertValidAttendanceQuery(dto({})));
});

test('assertValidAttendanceQuery: a reversed date range (from > to) is rejected (400), not silently empty', () => {
  assert.throws(() => assertValidAttendanceQuery(dto({ from: '2026-11-30', to: '2026-11-01' })), BadRequestException);
});

test('assertValidAttendanceQuery: from equal to to is accepted (a valid single-day range)', () => {
  assert.doesNotThrow(() => assertValidAttendanceQuery(dto({ from: '2026-11-15', to: '2026-11-15' })));
});
