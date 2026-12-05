import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from 'class-validator';
import { CreateReturnDto, CreateReturnLineDto } from './create-return.dto';

// claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
// Implementation (Phase 1)"): covers returnerName/actualReturnDate/note,
// same Object.assign(new Dto(), {...}) + validate() pattern as
// requisitions/dto/v232-document-fields.dto.spec.ts.
function createDto(fields: Partial<CreateReturnDto> = {}): CreateReturnDto {
  return Object.assign(new CreateReturnDto(), {
    lines: [Object.assign(new CreateReturnLineDto(), { requisitionLineId: '11111111-1111-1111-1111-111111111111', quantity: 1 })],
    ...fields,
  });
}

test('CreateReturnDto: omitting returnerName/actualReturnDate/note is valid (backward compatible)', async () => {
  const errors = await validate(createDto());
  assert.deepEqual(errors, []);
});

test('CreateReturnDto: returnerName, a YYYY-MM-DD actualReturnDate, and note are accepted together', async () => {
  const errors = await validate(createDto({ returnerName: 'Somchai', actualReturnDate: '2026-12-05', note: 'returned early' }));
  assert.deepEqual(errors, []);
});

test('CreateReturnDto: actualReturnDate accepts the YYYY-MM-DD format', async () => {
  const errors = await validate(createDto({ actualReturnDate: '2026-01-31' }));
  assert.deepEqual(errors, []);
});

test('CreateReturnDto: a non-date actualReturnDate is rejected', async () => {
  const errors = await validate(createDto({ actualReturnDate: 'not-a-date' as never }));
  assert.ok(errors.some((e) => e.property === 'actualReturnDate'));
});

// claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
// Implementation (Phase 1)"): "Validate and handle the API date format
// YYYY-MM-DD consistently." A plain @IsDateString() was confirmed, by
// direct test, to accept a full ISO 8601 date-TIME string with zero
// error -- not strict enough for a `date` column. This is the specific
// shape @Matches on the DTO must reject.
test('CreateReturnDto: a full ISO 8601 date-time string (not bare YYYY-MM-DD) is rejected', async () => {
  const errors = await validate(createDto({ actualReturnDate: '2026-12-05T23:59:59.999Z' as never }));
  assert.ok(errors.some((e) => e.property === 'actualReturnDate'));
});

test('CreateReturnDto: a slash-separated date is rejected', async () => {
  const errors = await validate(createDto({ actualReturnDate: '2026/12/05' as never }));
  assert.ok(errors.some((e) => e.property === 'actualReturnDate'));
});

test('CreateReturnDto: a non-string returnerName is rejected', async () => {
  const errors = await validate(createDto({ returnerName: 123 as never }));
  assert.ok(errors.some((e) => e.property === 'returnerName'));
});

test('CreateReturnDto: a non-string note is rejected', async () => {
  const errors = await validate(createDto({ note: 123 as never }));
  assert.ok(errors.some((e) => e.property === 'note'));
});

test('CreateReturnDto: no returnedBy-like property exists on this DTO at all', () => {
  const dto = createDto({ returnerName: 'Somchai' });
  assert.equal((dto as unknown as Record<string, unknown>).returnedBy, undefined);
});
