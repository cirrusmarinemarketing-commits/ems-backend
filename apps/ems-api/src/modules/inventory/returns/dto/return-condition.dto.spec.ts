import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from 'class-validator';
import { CreateReturnDto, CreateReturnLineDto } from './create-return.dto';
import { ReturnLineCondition } from '../entities/return-line.entity';

// claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2 Backend
// Workflow Implementation"), Part 4 (Phase 2 test requirements):
// "damaged return lines require a remark" and the condition/remark
// validation half of "reject unsupported condition values" -- the DTO
// boundary only. The database CHECK constraint
// (return_lines_damaged_requires_remark), the trigger's stock-crediting
// behavior, and partial-return/multiple-line stock-ledger effects are
// NOT exercised here -- they require a real Postgres connection, which
// this task's own restrictions forbid this round (see this feature's
// implementation report's own "NOT TESTED" section).
function lineDto(fields: Partial<CreateReturnLineDto> = {}): CreateReturnLineDto {
  return Object.assign(new CreateReturnLineDto(), {
    requisitionLineId: '11111111-1111-1111-1111-111111111111',
    quantity: 1,
    ...fields,
  });
}

function returnDto(lines: CreateReturnLineDto[]): CreateReturnDto {
  return Object.assign(new CreateReturnDto(), { lines });
}

test('CreateReturnLineDto: omitting condition is valid (defaults to good in the service, not the DTO)', async () => {
  const errors = await validate(lineDto());
  assert.deepEqual(errors, []);
});

test('CreateReturnLineDto: condition "good" is accepted with no remark', async () => {
  const errors = await validate(lineDto({ condition: ReturnLineCondition.GOOD }));
  assert.deepEqual(errors, []);
});

test('CreateReturnLineDto: condition "lost" is accepted with no remark', async () => {
  const errors = await validate(lineDto({ condition: ReturnLineCondition.LOST }));
  assert.deepEqual(errors, []);
});

test('CreateReturnLineDto: condition "damaged" WITH a meaningful remark is accepted', async () => {
  const errors = await validate(lineDto({ condition: ReturnLineCondition.DAMAGED, remark: 'cracked housing' }));
  assert.deepEqual(errors, []);
});

test('CreateReturnLineDto: condition "damaged" with NO remark is rejected', async () => {
  const errors = await validate(lineDto({ condition: ReturnLineCondition.DAMAGED }));
  assert.ok(errors.some((e) => e.property === 'remark'));
});

test('CreateReturnLineDto: condition "damaged" with an EMPTY STRING remark is rejected', async () => {
  const errors = await validate(lineDto({ condition: ReturnLineCondition.DAMAGED, remark: '' }));
  assert.ok(errors.some((e) => e.property === 'remark'));
});

test('CreateReturnLineDto: condition "damaged" with a WHITESPACE-ONLY remark is rejected', async () => {
  const errors = await validate(lineDto({ condition: ReturnLineCondition.DAMAGED, remark: '   ' }));
  assert.ok(errors.some((e) => e.property === 'remark'));
});

test('CreateReturnLineDto: an unsupported condition value is rejected', async () => {
  const errors = await validate(lineDto({ condition: 'scrapped' as never }));
  assert.ok(errors.some((e) => e.property === 'condition'));
});

test('CreateReturnLineDto: a remark supplied on a "good" line (not required, but not forbidden either) is accepted', async () => {
  const errors = await validate(lineDto({ condition: ReturnLineCondition.GOOD, remark: 'returned complete, box included' }));
  assert.deepEqual(errors, []);
});

test('CreateReturnDto: a mix of good/damaged/lost lines in one request all validate independently (partial-return / multiple-lines shape)', async () => {
  const dto = returnDto([
    lineDto({ requisitionLineId: '11111111-1111-1111-1111-111111111111', condition: ReturnLineCondition.GOOD }),
    lineDto({ requisitionLineId: '22222222-2222-2222-2222-222222222222', condition: ReturnLineCondition.DAMAGED, remark: 'bent connector' }),
    lineDto({ requisitionLineId: '33333333-3333-3333-3333-333333333333', condition: ReturnLineCondition.LOST }),
  ]);
  const errors = await validate(dto);
  assert.deepEqual(errors, []);
});

test('CreateReturnDto: one damaged line missing its remark fails validation even when the other lines are fine', async () => {
  const dto = returnDto([
    lineDto({ requisitionLineId: '11111111-1111-1111-1111-111111111111', condition: ReturnLineCondition.GOOD }),
    lineDto({ requisitionLineId: '22222222-2222-2222-2222-222222222222', condition: ReturnLineCondition.DAMAGED }),
  ]);
  const errors = await validate(dto);
  assert.ok(errors.length > 0);
});
