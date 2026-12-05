import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from 'class-validator';
import { CreateInventoryItemDto } from './create-inventory-item.dto';
import { UpdateInventoryItemDto } from './update-inventory-item.dto';
import { ReturnPolicy } from '../entities/inventory-item.entity';

// [v231 -- Inventory Item Activation and Reorder Point Implementation]
// Same pattern query-attendance.dto.spec.ts's own tests already use --
// `Object.assign(new Dto(), {...})` + `validate()` directly, not
// plainToInstance (no @Type() transform is attached to either new field,
// matching unitPrice's own existing convention on these same two DTOs).
function createDto(fields: Partial<CreateInventoryItemDto>): CreateInventoryItemDto {
  return Object.assign(new CreateInventoryItemDto(), {
    description: 'Test part',
    partCode: 'ABC123',
    brandId: '11111111-1111-1111-1111-111111111111',
    categoryId: '22222222-2222-2222-2222-222222222222',
    unitId: '33333333-3333-3333-3333-333333333333',
    companyId: '44444444-4444-4444-4444-444444444444',
    unitPrice: 10,
    returnPolicy: ReturnPolicy.NONE,
    createdBy: '55555555-5555-5555-5555-555555555555',
    ...fields,
  });
}

function updateDto(fields: Partial<UpdateInventoryItemDto>): UpdateInventoryItemDto {
  return Object.assign(new UpdateInventoryItemDto(), fields);
}

test('CreateInventoryItemDto: omitting isActive/reorderPoint is valid (defaults applied by the service, not the DTO)', async () => {
  const errors = await validate(createDto({}));
  assert.deepEqual(errors, []);
});

test('CreateInventoryItemDto: a valid boolean isActive is accepted', async () => {
  const errorsTrue = await validate(createDto({ isActive: true }));
  assert.deepEqual(errorsTrue, []);
  const errorsFalse = await validate(createDto({ isActive: false }));
  assert.deepEqual(errorsFalse, []);
});

test('CreateInventoryItemDto: a non-boolean isActive is rejected', async () => {
  const errors = await validate(createDto({ isActive: 'yes' as never }));
  assert.ok(errors.some((e) => e.property === 'isActive'));
});

test('CreateInventoryItemDto: a zero reorderPoint is accepted', async () => {
  const errors = await validate(createDto({ reorderPoint: 0 }));
  assert.deepEqual(errors, []);
});

test('CreateInventoryItemDto: a positive reorderPoint is accepted', async () => {
  const errors = await validate(createDto({ reorderPoint: 12.5 }));
  assert.deepEqual(errors, []);
});

test('CreateInventoryItemDto: a negative reorderPoint is rejected', async () => {
  const errors = await validate(createDto({ reorderPoint: -1 }));
  assert.ok(errors.some((e) => e.property === 'reorderPoint'));
});

test('CreateInventoryItemDto: a non-numeric reorderPoint is rejected', async () => {
  const errors = await validate(createDto({ reorderPoint: 'five' as never }));
  assert.ok(errors.some((e) => e.property === 'reorderPoint'));
});

test('UpdateInventoryItemDto: an empty update (every field omitted) is valid, preserving existing compatibility', async () => {
  const errors = await validate(updateDto({}));
  assert.deepEqual(errors, []);
});

test('UpdateInventoryItemDto: isActive=false (deactivate) is valid', async () => {
  const errors = await validate(updateDto({ isActive: false }));
  assert.deepEqual(errors, []);
});

test('UpdateInventoryItemDto: isActive=true (reactivate) is valid', async () => {
  const errors = await validate(updateDto({ isActive: true }));
  assert.deepEqual(errors, []);
});

test('UpdateInventoryItemDto: a negative reorderPoint is rejected', async () => {
  const errors = await validate(updateDto({ reorderPoint: -0.001 }));
  assert.ok(errors.some((e) => e.property === 'reorderPoint'));
});

test('UpdateInventoryItemDto: a zero reorderPoint is accepted', async () => {
  const errors = await validate(updateDto({ reorderPoint: 0 }));
  assert.deepEqual(errors, []);
});
