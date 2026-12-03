import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PayrollCalculationSnapshotController } from './payroll-calculation-snapshots.controller';

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 4] Same gap as Finding 1/2: GET /payroll-calculation-snapshots
// returns an employee's calculation breakdown (socialSecurityBaseUsed,
// actualHours, overtimeHours, etc.) keyed only by payrollRecordId, with
// no ownership check before this round -- any payroll.read holder could
// supply/guess any payrollRecordId.
function makeController(options: { grantedCodes: string[]; parentEmployeeId: string | null }) {
  return new PayrollCalculationSnapshotController(
    {
      findByPayrollRecord: async () => ({ id: 'snap-1' }),
      getParentEmployeeId: async () => options.parentEmployeeId,
    } as never,
    { getPermissionCodesForUser: async () => new Set(options.grantedCodes) } as never,
  );
}

test('Finding 4: a Technician (payroll.read only) reading their OWN payroll record\'s snapshot succeeds', async () => {
  const controller = makeController({ grantedCodes: ['payroll.read'], parentEmployeeId: 'technician-1' });
  const result = await controller.findByPayrollRecord('rec-1', { id: 'technician-1' } as never);
  assert.ok(result.snapshot);
});

test('Finding 4: a Technician attempting to read ANOTHER employee\'s snapshot is rejected', async () => {
  const controller = makeController({ grantedCodes: ['payroll.read'], parentEmployeeId: 'someone-else' });
  await assert.rejects(() => controller.findByPayrollRecord('rec-1', { id: 'technician-1' } as never));
});

test('Finding 4: an Accountant (compensation.read) can read any employee\'s snapshot', async () => {
  const controller = makeController({ grantedCodes: ['payroll.read', 'compensation.read'], parentEmployeeId: 'someone-else' });
  const result = await controller.findByPayrollRecord('rec-1', { id: 'accountant-1' } as never);
  assert.ok(result.snapshot);
});
