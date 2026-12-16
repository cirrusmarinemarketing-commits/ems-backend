import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from 'class-validator';
import { CreateStockAdjustmentDto, CreateStockAdjustmentLineDto } from './create-stock-adjustment.dto';
import { AdjustmentDirection } from '../entities/stock-adjustment.entity';

// claude_prompt.txt ("Implement stock increase support in the existing
// Inventory Stock Adjustments feature"), Testing: "Invalid direction/type
// and quantity validation." Same Object.assign(new Dto(), {...}) +
// validate() pattern this repo's other DTO specs already use (e.g.
// requisition-expected-return-date.dto.spec.ts) -- `lines` is built from a
// real CreateStockAdjustmentLineDto instance so @ValidateNested's own
// recursion has real class-validator metadata to walk; irrelevant to what
// this file actually tests, but needed so the unrelated `lines` field
// doesn't itself fail validation.
function createDto(fields: Partial<CreateStockAdjustmentDto> = {}): CreateStockAdjustmentDto {
  return Object.assign(new CreateStockAdjustmentDto(), {
    reason: 'test',
    lines: [Object.assign(new CreateStockAdjustmentLineDto(), {
      lotId: '11111111-1111-1111-1111-111111111111',
      partId: '22222222-2222-2222-2222-222222222222',
      quantity: 1,
    })],
    ...fields,
  });
}

test('direction: omitted is valid (preserves existing API compatibility -- defaults to decrease downstream)', async () => {
  const errors = await validate(createDto());
  assert.deepEqual(errors, []);
});

test('direction: "increase" is accepted', async () => {
  const errors = await validate(createDto({ direction: AdjustmentDirection.INCREASE }));
  assert.deepEqual(errors, []);
});

test('direction: "decrease" is accepted', async () => {
  const errors = await validate(createDto({ direction: AdjustmentDirection.DECREASE }));
  assert.deepEqual(errors, []);
});

test('direction: an invalid/unknown value is rejected', async () => {
  const errors = await validate(createDto({ direction: 'sideways' as never }));
  assert.ok(errors.some((e) => e.property === 'direction'));
});

test('direction: a different-but-plausible string ("INCREASE", wrong case) is rejected -- the enum values are lowercase only', async () => {
  const errors = await validate(createDto({ direction: 'INCREASE' as never }));
  assert.ok(errors.some((e) => e.property === 'direction'));
});

// Regression: quantity validation is unaffected by the direction field --
// still rejects non-positive values and enforces the 0.001 floor,
// regardless of which direction is requested.
test('quantity: negative is still rejected for an increase line', async () => {
  const dto = createDto({
    direction: AdjustmentDirection.INCREASE,
    lines: [Object.assign(new CreateStockAdjustmentLineDto(), {
      lotId: '11111111-1111-1111-1111-111111111111',
      partId: '22222222-2222-2222-2222-222222222222',
      quantity: -5,
    })],
  });
  const errors = await validate(dto);
  const lineErrors = errors.find((e) => e.property === 'lines')?.children?.[0];
  assert.ok(lineErrors?.children?.some((c) => c.property === 'quantity'));
});

test('quantity: below the 0.001 floor is still rejected for a decrease line', async () => {
  const dto = createDto({
    direction: AdjustmentDirection.DECREASE,
    lines: [Object.assign(new CreateStockAdjustmentLineDto(), {
      lotId: '11111111-1111-1111-1111-111111111111',
      partId: '22222222-2222-2222-2222-222222222222',
      quantity: 0.0001,
    })],
  });
  const errors = await validate(dto);
  const lineErrors = errors.find((e) => e.property === 'lines')?.children?.[0];
  assert.ok(lineErrors?.children?.some((c) => c.property === 'quantity'));
});

test('quantity: exactly 0.001 is still valid, for either direction', async () => {
  const increaseErrors = await validate(createDto({
    direction: AdjustmentDirection.INCREASE,
    lines: [Object.assign(new CreateStockAdjustmentLineDto(), {
      lotId: '11111111-1111-1111-1111-111111111111',
      partId: '22222222-2222-2222-2222-222222222222',
      quantity: 0.001,
    })],
  }));
  assert.deepEqual(increaseErrors, []);

  const decreaseErrors = await validate(createDto({
    direction: AdjustmentDirection.DECREASE,
    lines: [Object.assign(new CreateStockAdjustmentLineDto(), {
      lotId: '11111111-1111-1111-1111-111111111111',
      partId: '22222222-2222-2222-2222-222222222222',
      quantity: 0.001,
    })],
  }));
  assert.deepEqual(decreaseErrors, []);
});
