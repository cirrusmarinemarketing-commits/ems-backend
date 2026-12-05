import assert from 'node:assert/strict';
import test from 'node:test';
import 'reflect-metadata';
import { validateSync } from 'class-validator';
import { buildCtlItems } from './quotation-build.util';
import { CreateQuotationDto } from './dto/create-quotation.dto';

test('CreateQuotationDto validates CTL priceOverridden markers as booleans', () => {
  const invalid = Object.assign(new CreateQuotationDto(), {
    ctlState: { labour: { priceOverridden: 'true' } },
  });
  const valid = Object.assign(new CreateQuotationDto(), {
    ctlState: { labour: { priceOverridden: true } },
  });

  assert.ok(validateSync(invalid).some((error) => error.property === 'ctlState'));
  assert.equal(validateSync(valid).some((error) => error.property === 'ctlState'), false);
});

test('buildCtlItems preserves the optional CTL priceOverridden marker', () => {
  const items = buildCtlItems({
    ctlState: {
      labour: { included: true, price: 123, total: 131.61, priceOverridden: true },
      gasoline: { included: true, price: 50, total: 53.5, priceOverridden: false },
    },
  } as never);

  assert.equal(items[0].price, 123);
  assert.equal(items[0].priceOverridden, true);
  assert.equal(items[1].priceOverridden, false);
});

