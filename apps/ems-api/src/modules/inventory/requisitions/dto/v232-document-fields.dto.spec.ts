import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from 'class-validator';
import { CreateRequisitionDto, CreateRequisitionLineDto } from './create-requisition.dto';
import { UpdateRequisitionDto } from './update-requisition.dto';

// claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
// Implementation (Phase 1)"): same pattern as this directory's existing
// requisition-expected-return-date.dto.spec.ts (Object.assign(new
// Dto(), {...}) + validate() directly) -- covers borrowerName/note,
// which that file does not.
function createDto(fields: Partial<CreateRequisitionDto> = {}): CreateRequisitionDto {
  return Object.assign(new CreateRequisitionDto(), {
    lines: [Object.assign(new CreateRequisitionLineDto(), { partId: '11111111-1111-1111-1111-111111111111', quantity: 1 })],
    ...fields,
  });
}

test('CreateRequisitionDto: omitting borrowerName and note is valid (backward compatible)', async () => {
  const errors = await validate(createDto());
  assert.deepEqual(errors, []);
});

test('CreateRequisitionDto: borrowerName and note are accepted together', async () => {
  const errors = await validate(createDto({ borrowerName: 'Somchai', note: 'borrowed for ship repair' }));
  assert.deepEqual(errors, []);
});

test('CreateRequisitionDto: borrowerName/note do not interfere with expectedReturnDate validation', async () => {
  const errors = await validate(createDto({ borrowerName: 'Somchai', note: 'note', expectedReturnDate: '2026-12-10' }));
  assert.deepEqual(errors, []);
});

test('CreateRequisitionDto: a non-string borrowerName is rejected', async () => {
  const errors = await validate(createDto({ borrowerName: 123 as never }));
  assert.ok(errors.some((e) => e.property === 'borrowerName'));
});

test('CreateRequisitionDto: a non-string note is rejected', async () => {
  const errors = await validate(createDto({ note: 123 as never }));
  assert.ok(errors.some((e) => e.property === 'note'));
});

test('CreateRequisitionDto: no requestedBy-like property exists on this DTO at all', () => {
  const dto = createDto({ borrowerName: 'Somchai' });
  assert.equal((dto as unknown as Record<string, unknown>).requestedBy, undefined);
});

test('UpdateRequisitionDto: still scoped to expectedReturnDate only -- borrowerName/note were deliberately not added to the update path', () => {
  const dto = new UpdateRequisitionDto();
  assert.equal((dto as unknown as Record<string, unknown>).borrowerName, undefined);
  assert.equal((dto as unknown as Record<string, unknown>).note, undefined);
});
