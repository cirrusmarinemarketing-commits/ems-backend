import assert from 'node:assert/strict';
import test from 'node:test';
import 'reflect-metadata';
import { validateSync } from 'class-validator';
import { buildCtlItems, buildGroupsAndLines } from './quotation-build.util';
import { CreateQuotationDto, CtlRowStateDto } from './dto/create-quotation.dto';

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

test('CtlRowStateDto accepts free-length string descriptions and rejects non-strings', () => {
  const valid = Object.assign(new CtlRowStateDto(), {
    dayDescriptions: ['one', '', 'three', 'four'],
  });
  const invalid = Object.assign(new CtlRowStateDto(), {
    dayDescriptions: ['one', 2],
  });
  const invalidQuotation = Object.assign(new CreateQuotationDto(), {
    ctlState: { labour: { dayDescriptions: ['one', 2] } },
  });

  assert.equal(validateSync(valid).length, 0);
  assert.ok(validateSync(invalid).some((error) => error.property === 'dayDescriptions'));
  assert.ok(validateSync(invalidQuotation).some((error) => error.property === 'ctlState'));
});

test('buildCtlItems preserves free-length descriptions exactly', () => {
  const dayDescriptions = ['one', '', 'three', 'four'];
  const items = buildCtlItems({
    ctlState: { labour: { included: true, price: 123, dayDescriptions } },
  } as never);

  assert.deepEqual(items[0].dayDescriptions, dayDescriptions);
});

test('generated Labour notes keep the summary and print plain non-empty lines in order', () => {
  const { lines } = buildGroupsAndLines({
    ctlState: {
      labour: {
        included: true,
        price: 123,
        total: 123,
        days: 3,
        technicians: 2,
        dayDescriptions: ['First', '', '  ', 'Third'],
      },
    },
  } as never);

  assert.equal(lines[0].lineNotes, '3 Day / 2 Technicians\nFirst\nThird');
});

