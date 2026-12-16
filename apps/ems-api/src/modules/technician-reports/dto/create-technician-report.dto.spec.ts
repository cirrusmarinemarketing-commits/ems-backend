import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateTechnicianReportDto } from './create-technician-report.dto';

// claude_prompt.txt ("Implement Office Daily Report enhancements"): the
// DTO-level format guard for `workDate` -- a plain `YYYY-MM-DD` shape
// check, deliberately distinct from `@IsDateString()` (used elsewhere on
// this same DTO for full ISO datetimes). The actual future-date/>7-days/
// invalid-calendar-date business rules are service-level (see
// technician-reports-office-work-date.spec.ts) and are NOT duplicated
// here -- this file only proves the API boundary itself rejects the wrong
// shape before a request ever reaches the service.

function base(): Record<string, unknown> {
  return { workDescription: 'did office things' };
}

test('workDate: omitted is valid', async () => {
  const dto = plainToInstance(CreateTechnicianReportDto, base());
  const errors = await validate(dto);
  assert.deepEqual(errors.filter((e) => e.property === 'workDate'), []);
});

test('workDate: a well-formed YYYY-MM-DD string is valid', async () => {
  const dto = plainToInstance(CreateTechnicianReportDto, { ...base(), workDate: '2026-12-09' });
  const errors = await validate(dto);
  assert.deepEqual(errors.filter((e) => e.property === 'workDate'), []);
});

test('workDate: a full ISO datetime is rejected (not the expected plain-date shape)', async () => {
  const dto = plainToInstance(CreateTechnicianReportDto, { ...base(), workDate: '2026-12-09T00:00:00Z' });
  const errors = await validate(dto);
  assert.ok(errors.some((e) => e.property === 'workDate'));
});

test('workDate: a malformed string is rejected', async () => {
  const dto = plainToInstance(CreateTechnicianReportDto, { ...base(), workDate: '12/09/2026' });
  const errors = await validate(dto);
  assert.ok(errors.some((e) => e.property === 'workDate'));
});

test('workDate: a non-string value is rejected', async () => {
  const dto = plainToInstance(CreateTechnicianReportDto, { ...base(), workDate: 20261209 });
  const errors = await validate(dto);
  assert.ok(errors.some((e) => e.property === 'workDate'));
});
