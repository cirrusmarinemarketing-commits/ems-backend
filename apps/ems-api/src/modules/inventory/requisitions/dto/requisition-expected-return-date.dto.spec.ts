import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from 'class-validator';
import { CreateRequisitionDto, CreateRequisitionLineDto } from './create-requisition.dto';
import { UpdateRequisitionDto } from './update-requisition.dto';

// [v232 -- Inventory Requisition Expected Return Date] Same pattern this
// session's other DTO specs already use (Object.assign(new Dto(), {...})
// + validate() directly). `lines` is built from real
// CreateRequisitionLineDto instances (not plain objects) so
// @ValidateNested's own recursion has real class-validator metadata to
// walk -- irrelevant to what this file actually tests (expectedReturnDate),
// but needed so the unrelated `lines` field doesn't itself fail validation.
function createDto(fields: Partial<CreateRequisitionDto> = {}): CreateRequisitionDto {
  return Object.assign(new CreateRequisitionDto(), {
    lines: [Object.assign(new CreateRequisitionLineDto(), { partId: '11111111-1111-1111-1111-111111111111', quantity: 1 })],
    ...fields,
  });
}

function updateDto(fields: Partial<UpdateRequisitionDto> = {}): UpdateRequisitionDto {
  return Object.assign(new UpdateRequisitionDto(), fields);
}

test('CreateRequisitionDto: omitting expectedReturnDate is valid (preserves existing behavior)', async () => {
  const errors = await validate(createDto());
  assert.deepEqual(errors, []);
});

test('CreateRequisitionDto: a valid ISO date string is accepted', async () => {
  const errors = await validate(createDto({ expectedReturnDate: '2026-12-10' }));
  assert.deepEqual(errors, []);
});

test('CreateRequisitionDto: a non-date string is rejected', async () => {
  const errors = await validate(createDto({ expectedReturnDate: 'not-a-date' as never }));
  assert.ok(errors.some((e) => e.property === 'expectedReturnDate'));
});

test('UpdateRequisitionDto: an empty update (field omitted) is valid', async () => {
  const errors = await validate(updateDto());
  assert.deepEqual(errors, []);
});

test('UpdateRequisitionDto: a valid ISO date string is accepted', async () => {
  const errors = await validate(updateDto({ expectedReturnDate: '2026-12-15' }));
  assert.deepEqual(errors, []);
});

test('UpdateRequisitionDto: a non-date string is rejected', async () => {
  const errors = await validate(updateDto({ expectedReturnDate: 'soon' as never }));
  assert.ok(errors.some((e) => e.property === 'expectedReturnDate'));
});
