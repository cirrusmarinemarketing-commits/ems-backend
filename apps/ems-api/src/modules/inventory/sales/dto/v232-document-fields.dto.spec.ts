import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from 'class-validator';
import { CreateSaleDto, CreateSaleLineDto } from './create-sale.dto';

// claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
// Implementation (Phase 1)"): covers customerPhone/customerTaxId/
// customerAddress/paymentMethod/note, and specifically that note is
// independent of vesselName -- "Preserve existing vesselName
// behavior... Ensure the new note field is independent of vesselName"
// is this task's own explicit requirement.
function createDto(fields: Partial<CreateSaleDto> = {}): CreateSaleDto {
  return Object.assign(new CreateSaleDto(), {
    customerName: 'Somchai',
    lines: [Object.assign(new CreateSaleLineDto(), { partId: '11111111-1111-1111-1111-111111111111', quantity: 1 })],
    ...fields,
  });
}

test('CreateSaleDto: omitting all 5 new fields is valid (backward compatible)', async () => {
  const errors = await validate(createDto());
  assert.deepEqual(errors, []);
});

test('CreateSaleDto: all 5 new fields are accepted together, alongside vesselName', async () => {
  const errors = await validate(
    createDto({
      vesselName: 'MV Example',
      customerPhone: '081-234-5678',
      customerTaxId: '1234567890123',
      customerAddress: '123 Port Road',
      paymentMethod: 'cash',
      note: 'paid in cash on delivery',
    }),
  );
  assert.deepEqual(errors, []);
});

test('CreateSaleDto: note and vesselName are independent -- setting note alone leaves vesselName unset, and vice versa', () => {
  const noteOnly = createDto({ note: 'a note' });
  assert.equal(noteOnly.vesselName, undefined);
  assert.equal(noteOnly.note, 'a note');

  const vesselOnly = createDto({ vesselName: 'MV Example' });
  assert.equal(vesselOnly.note, undefined);
  assert.equal(vesselOnly.vesselName, 'MV Example');
});

test('CreateSaleDto: setting note does not alter vesselName\'s own value when both are present', () => {
  const dto = createDto({ vesselName: 'MV Example', note: 'a completely different string' });
  assert.equal(dto.vesselName, 'MV Example');
  assert.equal(dto.note, 'a completely different string');
  assert.notEqual(dto.vesselName, dto.note);
});

test('CreateSaleDto: a non-string value on any of the 5 new fields is rejected', async () => {
  const errors = await validate(
    createDto({
      customerPhone: 1 as never,
      customerTaxId: 2 as never,
      customerAddress: 3 as never,
      paymentMethod: 4 as never,
      note: 5 as never,
    }),
  );
  const invalidProps = errors.map((e) => e.property).sort();
  assert.deepEqual(invalidProps, ['customerAddress', 'customerPhone', 'customerTaxId', 'note', 'paymentMethod']);
});

test('CreateSaleDto: no createdBy-like property exists on this DTO at all', () => {
  const dto = createDto({ customerPhone: '081-234-5678' });
  assert.equal((dto as unknown as Record<string, unknown>).createdBy, undefined);
});
