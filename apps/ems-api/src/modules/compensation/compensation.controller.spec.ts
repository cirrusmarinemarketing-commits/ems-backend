import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CompensationController } from './compensation.controller';

test('employee can fetch own current compensation without compensation.read and keeps wrapped response', async () => {
  const expected = { employeeId: 'user-1', baseSalary: '50000.00' };
  let permissionChecks = 0;
  const controller = new CompensationController(
    { findAsOf: async (id: string) => id === 'user-1' ? expected : null } as never,
    { assertPermission: async () => { permissionChecks++; } } as never,
  );
  assert.deepEqual(await controller.findCurrent('user-1', undefined, { id: 'user-1' } as never), { current: expected });
  assert.equal(permissionChecks, 0);
});

test('reading another employee compensation still requires compensation.read', async () => {
  let checked: string | null = null;
  const controller = new CompensationController(
    { findAsOf: async () => null } as never,
    { assertPermission: async (_userId: string, code: string) => { checked = code; } } as never,
  );
  await controller.findCurrent('user-2', undefined, { id: 'user-1' } as never);
  assert.equal(checked, 'compensation.read');
});

// [Employee Salary Data Migration, Backend API and Authorization,
// claude_prompt.txt] "Do not trust a client-supplied employeeId for
// own-salary requests. An employee must never be able to retrieve another
// employee's salary by modifying request parameters." A non-elevated
// caller asking for someone else's employeeId is rejected outright --
// never silently given their own data back instead, and never given the
// other employee's data either.
test('a mismatched employeeId is rejected, not silently substituted, when the permission check fails', async () => {
  const controller = new CompensationController(
    { findAsOf: async () => ({ employeeId: 'user-2', baseSalary: '999999.00' }) } as never,
    { assertPermission: async () => { throw new Error('Forbidden'); } } as never,
  );
  await assert.rejects(
    () => controller.findCurrent('user-2', undefined, { id: 'user-1' } as never),
    /Forbidden/,
  );
});
