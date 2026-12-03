import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PayrollRecordController } from './payroll.controller';

// [Employee Salary Data Migration, Backend API and Authorization,
// claude_prompt.txt] Unit coverage for the two Flutter-compatibility
// routes added this round (GET /payroll/employees, PATCH
// /payroll/employees/:employeeId/rate). No live database was available in
// this environment -- these exercise the controller's own composition
// logic against mocked CompensationService/TeamMemberService, same
// constructor-injection style as compensation.controller.spec.ts.

test('GET /payroll/employees composes the roster with each employee\'s current compensation', async () => {
  const controller = new PayrollRecordController(
    {} as never,
    {
      findCurrentForEmployees: async (ids: string[]) =>
        new Map([
          ['emp-1', { baseSalary: '45000.00', compensationType: 'salary' }],
          ['emp-2', { baseSalary: '350.50', compensationType: 'hourly' }],
        ]),
    } as never,
    {
      findAll: async () => [
        { id: 'emp-1', name: 'Alice', employeeCode: 1001, department: 'Finance', employmentType: 'full_time', isActive: true },
        { id: 'emp-2', name: 'Bob', employeeCode: 1002, department: 'Operations', employmentType: 'full_time', isActive: true },
        { id: 'emp-3', name: 'Carol', employeeCode: 1003, department: 'Operations', employmentType: 'full_time', isActive: false },
      ],
    } as never,
    {} as never,
  );

  const { employees } = await controller.findAllEmployeesPayroll();
  assert.equal(employees.length, 3);

  const alice = employees.find((e: { employeeId: string }) => e.employeeId === 'emp-1');
  assert.equal(alice.salary, 45000);
  assert.equal(alice.hourlyRate, null);

  const bob = employees.find((e: { employeeId: string }) => e.employeeId === 'emp-2');
  assert.equal(bob.hourlyRate, 350.5);
  assert.equal(bob.salary, null);

  // Employee with no hr.compensation row at all -- both null, not zero or
  // omitted, and the listing still includes them (not silently dropped).
  const carol = employees.find((e: { employeeId: string }) => e.employeeId === 'emp-3');
  assert.equal(carol.salary, null);
  assert.equal(carol.hourlyRate, null);
  assert.equal(carol.employmentStatus, 'inactive');
});

test('PATCH /payroll/employees/:employeeId/rate with `salary` creates a new monthly salary compensation record, not an update', async () => {
  let created: Record<string, unknown> | null = null;
  const controller = new PayrollRecordController(
    {} as never,
    { create: async (dto: Record<string, unknown>) => { created = dto; return dto; } } as never,
    {} as never,
    {} as never,
  );

  await controller.updateEmployeeRate('emp-1', { salary: 50000 }, { id: 'admin-1' } as never);

  assert.equal(created?.employeeId, 'emp-1');
  assert.equal(created?.compensationType, 'salary');
  assert.equal(created?.baseSalary, 50000);
  assert.equal(created?.paymentFrequency, 'monthly');
  assert.equal(created?.createdBy, 'admin-1');
  // effectiveDate must be a real date string, not client-supplied.
  assert.match(created?.effectiveDate as string, /^\d{4}-\d{2}-\d{2}$/);
});

test('PATCH /payroll/employees/:employeeId/rate with `hourlyRate` creates an hourly compensation record', async () => {
  let created: Record<string, unknown> | null = null;
  const controller = new PayrollRecordController(
    {} as never,
    { create: async (dto: Record<string, unknown>) => { created = dto; return dto; } } as never,
    {} as never,
    {} as never,
  );

  await controller.updateEmployeeRate('emp-2', { hourlyRate: 120 }, { id: 'admin-1' } as never);

  assert.equal(created?.compensationType, 'hourly');
  assert.equal(created?.baseSalary, 120);
  assert.equal(created?.paymentFrequency, 'hourly');
});

test('PATCH /payroll/employees/:employeeId/rate rejects a body with neither field', async () => {
  const controller = new PayrollRecordController(
    {} as never,
    { create: async () => { throw new Error('should not be called'); } } as never,
    {} as never,
    {} as never,
  );

  // updateEmployeeRate throws synchronously (it is not declared async),
  // so the rejection surfaces as a thrown error from this call itself,
  // not a rejected Promise -- caught directly rather than via
  // assert.rejects, which expects a Promise-returning function.
  let threw = false;
  try {
    controller.updateEmployeeRate('emp-1', {}, { id: 'admin-1' } as never);
  } catch (err) {
    threw = true;
    assert.match((err as Error).message, /hourlyRate or salary is required/);
  }
  assert.equal(threw, true);
});

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 1] GET /payroll and GET /payroll/:id used to have no
// self-scoping at all -- any caller holding only payroll.read (which
// the Technician role holds, confirmed live in v220) could retrieve any
// employee's calculated pay by supplying a different employeeId or
// calling unscoped. These tests exercise the real findAll/findOne
// against a controller wired with a real-shaped (but in-memory)
// permission lookup, not a permission check mocked away to always
// pass/fail -- the SAME canViewAllPayroll() private method the real
// controller uses decides the outcome from the fake
// getPermissionCodesForUser() result, exactly as PermissionGuard would.
function makePayrollController(options: {
  findAllSpy?: (query: unknown) => void;
  findOneResult?: { id: string; employeeId: string } | null;
  grantedCodes: string[];
}) {
  const { findAllSpy, findOneResult, grantedCodes } = options;
  return new PayrollRecordController(
    {
      findAll: async (query: unknown) => {
        findAllSpy?.(query);
        return [];
      },
      findOne: async () => findOneResult ?? null,
    } as never,
    {} as never,
    {} as never,
    { getPermissionCodesForUser: async () => new Set(grantedCodes) } as never,
  );
}

test('Finding 1: a Technician (payroll.read only) listing payroll is forced to their own employeeId, regardless of what they pass', async () => {
  let capturedQuery: unknown;
  const controller = makePayrollController({
    findAllSpy: (q) => { capturedQuery = q; },
    grantedCodes: ['payroll.read'],
  });
  await controller.findAll({ id: 'technician-1' } as never, 'someone-elses-id');
  assert.equal((capturedQuery as { employeeId?: string }).employeeId, 'technician-1');
});

test('Finding 1: an unfiltered list request from a Technician still resolves to only their own employeeId', async () => {
  let capturedQuery: unknown;
  const controller = makePayrollController({
    findAllSpy: (q) => { capturedQuery = q; },
    grantedCodes: ['payroll.read'],
  });
  await controller.findAll({ id: 'technician-1' } as never, undefined);
  assert.equal((capturedQuery as { employeeId?: string }).employeeId, 'technician-1');
});

test('Finding 1: an Accountant (compensation.read) can list another employee\'s payroll records', async () => {
  let capturedQuery: unknown;
  const controller = makePayrollController({
    findAllSpy: (q) => { capturedQuery = q; },
    grantedCodes: ['payroll.read', 'compensation.read'],
  });
  await controller.findAll({ id: 'accountant-1' } as never, 'technician-1');
  assert.equal((capturedQuery as { employeeId?: string }).employeeId, 'technician-1');
});

test('Finding 1: a Technician reading their OWN payroll record by id succeeds', async () => {
  const controller = makePayrollController({
    findOneResult: { id: 'rec-1', employeeId: 'technician-1' },
    grantedCodes: ['payroll.read'],
  });
  const result = await controller.findOne('rec-1', { id: 'technician-1' } as never);
  assert.equal((result as { id: string }).id, 'rec-1');
});

test('Finding 1: a Technician attempting to read ANOTHER employee\'s payroll record by id is rejected', async () => {
  const controller = makePayrollController({
    findOneResult: { id: 'rec-1', employeeId: 'someone-else' },
    grantedCodes: ['payroll.read'],
  });
  await assert.rejects(() => controller.findOne('rec-1', { id: 'technician-1' } as never));
});

test('Finding 1: an HR Officer (compensation.read) can read another employee\'s payroll record by id', async () => {
  const controller = makePayrollController({
    findOneResult: { id: 'rec-1', employeeId: 'technician-1' },
    grantedCodes: ['payroll.read', 'compensation.read'],
  });
  const result = await controller.findOne('rec-1', { id: 'hr-officer-1' } as never);
  assert.equal((result as { id: string }).id, 'rec-1');
});
