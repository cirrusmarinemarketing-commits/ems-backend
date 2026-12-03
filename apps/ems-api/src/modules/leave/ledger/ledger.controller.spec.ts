import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LeaveBalanceAdjustmentController } from './ledger.controller';

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 4] Same gap and same fix as balances.controller.ts.
function makeController(options: {
  grantedCodes: string[];
  findAllSpy?: () => void;
  findAllForEmployeeSpy?: (employeeId: string) => void;
  findOneResult?: { id: string; employeeId: string } | null;
}) {
  return new LeaveBalanceAdjustmentController(
    {
      findAll: async () => { options.findAllSpy?.(); return []; },
      findAllForEmployee: async (employeeId: string) => { options.findAllForEmployeeSpy?.(employeeId); return []; },
      findOne: async () => options.findOneResult ?? null,
    } as never,
    { getPermissionCodesForUser: async () => new Set(options.grantedCodes) } as never,
  );
}

test('Finding 4: a Technician (no leave.approve) listing ledger entries gets only their OWN', async () => {
  let captured: string | undefined;
  const controller = makeController({ grantedCodes: ['leave.read'], findAllForEmployeeSpy: (id) => { captured = id; } });
  await controller.findAll({ id: 'technician-1' } as never);
  assert.equal(captured, 'technician-1');
});

test('Finding 4: an HR Officer (leave.approve) listing ledger entries gets every employee\'s', async () => {
  let called = false;
  const controller = makeController({ grantedCodes: ['leave.read', 'leave.approve'], findAllSpy: () => { called = true; } });
  await controller.findAll({ id: 'hr-1' } as never);
  assert.equal(called, true);
});

test('Finding 4: a Technician attempting to read ANOTHER employee\'s ledger entry by id is rejected', async () => {
  const controller = makeController({ grantedCodes: ['leave.read'], findOneResult: { id: 'adj-1', employeeId: 'someone-else' } });
  await assert.rejects(() => controller.findOne('adj-1', { id: 'technician-1' } as never));
});
