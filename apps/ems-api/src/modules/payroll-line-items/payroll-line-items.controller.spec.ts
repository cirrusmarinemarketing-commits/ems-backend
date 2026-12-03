import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PayrollLineItemController } from './payroll-line-items.controller';

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 2] PayrollLineItem has no employeeId of its own; ownership is
// always via its parent PayrollRecord. Before this round, findAll/
// findOne had no ownership check at all -- any `payroll.read` holder
// could retrieve another employee's financial breakdown by supplying a
// payrollRecordId/line-item id that wasn't theirs. These tests exercise
// the real canViewAllPayroll()/ownership logic against a fake
// permission lookup and a fake parent-record owner, not a check mocked
// away to always pass.
function makeController(options: {
  grantedCodes: string[];
  parentEmployeeId?: string;
  findAllSpy?: (payrollRecordId: string | undefined) => void;
  findAllForEmployeeSpy?: (employeeId: string) => void;
  findOneResult?: { id: string; payrollRecordId: string } | null;
}) {
  const { grantedCodes, parentEmployeeId, findAllSpy, findAllForEmployeeSpy, findOneResult } = options;
  return new PayrollLineItemController(
    {
      findAll: async (payrollRecordId?: string) => { findAllSpy?.(payrollRecordId); return []; },
      findAllForEmployee: async (employeeId: string) => { findAllForEmployeeSpy?.(employeeId); return []; },
      findOne: async () => findOneResult ?? null,
      getParentEmployeeId: async () => parentEmployeeId ?? null,
    } as never,
    { getPermissionCodesForUser: async () => new Set(grantedCodes) } as never,
  );
}

test('Finding 2: a Technician (payroll.read only) listing with no payrollRecordId gets only their OWN records\' line items', async () => {
  let capturedEmployeeId: string | undefined;
  const controller = makeController({
    grantedCodes: ['payroll.read'],
    findAllForEmployeeSpy: (id) => { capturedEmployeeId = id; },
  });
  await controller.findAll({ id: 'technician-1' } as never, undefined);
  assert.equal(capturedEmployeeId, 'technician-1');
});

test('Finding 2: a Technician supplying their OWN payrollRecordId succeeds', async () => {
  let capturedId: string | undefined;
  const controller = makeController({
    grantedCodes: ['payroll.read'],
    parentEmployeeId: 'technician-1',
    findAllSpy: (id) => { capturedId = id; },
  });
  await controller.findAll({ id: 'technician-1' } as never, 'rec-1');
  assert.equal(capturedId, 'rec-1');
});

test('Finding 2: a Technician supplying ANOTHER employee\'s payrollRecordId is rejected', async () => {
  const controller = makeController({
    grantedCodes: ['payroll.read'],
    parentEmployeeId: 'someone-else',
  });
  await assert.rejects(() => controller.findAll({ id: 'technician-1' } as never, 'rec-1'));
});

test('Finding 2: an Accountant (compensation.read) can list line items for any payrollRecordId', async () => {
  let capturedId: string | undefined;
  const controller = makeController({
    grantedCodes: ['payroll.read', 'compensation.read'],
    findAllSpy: (id) => { capturedId = id; },
  });
  await controller.findAll({ id: 'accountant-1' } as never, 'someone-elses-record');
  assert.equal(capturedId, 'someone-elses-record');
});

test('Finding 2: a Technician reading their OWN line item by id succeeds', async () => {
  const controller = makeController({
    grantedCodes: ['payroll.read'],
    parentEmployeeId: 'technician-1',
    findOneResult: { id: 'item-1', payrollRecordId: 'rec-1' },
  });
  const result = await controller.findOne('item-1', { id: 'technician-1' } as never);
  assert.equal((result as { id: string }).id, 'item-1');
});

test('Finding 2: a Technician attempting to read ANOTHER employee\'s line item by id is rejected', async () => {
  const controller = makeController({
    grantedCodes: ['payroll.read'],
    parentEmployeeId: 'someone-else',
    findOneResult: { id: 'item-1', payrollRecordId: 'rec-1' },
  });
  await assert.rejects(() => controller.findOne('item-1', { id: 'technician-1' } as never));
});
