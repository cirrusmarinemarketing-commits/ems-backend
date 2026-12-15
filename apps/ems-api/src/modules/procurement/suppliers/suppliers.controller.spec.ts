import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NotFoundException } from '@nestjs/common';
import { SupplierController } from './suppliers.controller';
import type { SupplierService, SupplierWithDetails } from './suppliers.service';

// claude_prompt.txt ("Complete Supplier CRUD API Responses"), required test
// "Missing supplier still returns 404": the 404 itself is thrown by the
// CONTROLLER (`if (!record) throw new NotFoundException(...)`), not the
// service -- suppliers.service.spec.ts covers service.findOne() returning
// null for a missing id, but never actually exercises the HTTP-facing 404.
// No suppliers.controller.spec.ts existed before this task; this file adds
// the minimal coverage for that one behavior plus the pass-through case,
// matching this repo's plain-fake node:test convention.

function makeController(record: SupplierWithDetails | null) {
  const service = {
    findOne: async () => record,
  } as unknown as SupplierService;
  return new SupplierController(service);
}

test('findOne: a missing supplier id still returns 404, unchanged by this task\'s response-shape change', async () => {
  const controller = makeController(null);
  await assert.rejects(() => controller.findOne('does-not-exist'), NotFoundException);
});

test('findOne: an existing supplier is returned as-is, bankAccounts/brandIds included', async () => {
  const record = {
    id: 's1',
    name: 'Acme Co',
    bankAccounts: [{ id: 'b1', supplierId: 's1', bankName: null, bankAccountName: 'Acme', bankAccountNumber: '1' }],
    brandIds: ['brand-1'],
  } as unknown as SupplierWithDetails;
  const controller = makeController(record);
  const result = await controller.findOne('s1');
  assert.equal(result, record);
});
