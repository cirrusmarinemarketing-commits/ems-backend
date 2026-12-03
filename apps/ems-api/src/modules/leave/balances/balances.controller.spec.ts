import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LeaveBalanceController } from './balances.controller';

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 4] findAll() used to take no parameters and return EVERY
// employee's leave balance to any leave.read holder.
function makeController(options: {
  grantedCodes: string[];
  findAllSpy?: () => void;
  findAllForEmployeeSpy?: (employeeId: string) => void;
  findOneResult?: { id: string; employeeId: string } | null;
}) {
  return new LeaveBalanceController(
    {
      findAll: async () => { options.findAllSpy?.(); return []; },
      findAllForEmployee: async (employeeId: string) => { options.findAllForEmployeeSpy?.(employeeId); return []; },
      findOne: async () => options.findOneResult ?? null,
    } as never,
    { getPermissionCodesForUser: async () => new Set(options.grantedCodes) } as never,
  );
}

test('Finding 4: a Technician (no leave.approve) listing balances gets only their OWN balance', async () => {
  let captured: string | undefined;
  const controller = makeController({ grantedCodes: ['leave.read'], findAllForEmployeeSpy: (id) => { captured = id; } });
  await controller.findAll({ id: 'technician-1' } as never);
  assert.equal(captured, 'technician-1');
});

test('Finding 4: an HR Officer (leave.approve) listing balances gets every employee\'s', async () => {
  let called = false;
  const controller = makeController({ grantedCodes: ['leave.read', 'leave.approve'], findAllSpy: () => { called = true; } });
  await controller.findAll({ id: 'hr-1' } as never);
  assert.equal(called, true);
});

test('Finding 4: a Technician attempting to read ANOTHER employee\'s balance by id is rejected', async () => {
  const controller = makeController({ grantedCodes: ['leave.read'], findOneResult: { id: 'bal-1', employeeId: 'someone-else' } });
  await assert.rejects(() => controller.findOne('bal-1', { id: 'technician-1' } as never));
});

test('Finding 4: a Technician reading their OWN balance by id succeeds', async () => {
  const controller = makeController({ grantedCodes: ['leave.read'], findOneResult: { id: 'bal-1', employeeId: 'technician-1' } });
  const result = await controller.findOne('bal-1', { id: 'technician-1' } as never);
  assert.equal((result as { id: string }).id, 'bal-1');
});
