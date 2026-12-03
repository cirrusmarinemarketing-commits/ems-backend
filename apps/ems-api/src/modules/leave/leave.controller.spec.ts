import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LeaveRequestController } from './leave.controller';

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 4] Before this round, findAll/findOne had NO ownership check
// at all -- any `leave.read` holder (effectively every self-service
// employee, since leave.read/.create are domain 'shared') could list or
// fetch ANY employee's leave requests, including free-text `reason`
// content. `create`/`approve`/`reject` also trusted client-supplied
// employeeId/createdBy/reviewedBy outright.
function makeController(options: { grantedCodes: string[] }) {
  const calls: Record<string, unknown> = {};
  const controller = new LeaveRequestController(
    {
      findAll: async (query: unknown) => { calls.findAll = query; return []; },
      findOne: async () => calls.findOneResult ?? null,
      create: async (dto: unknown) => { calls.create = dto; return dto; },
      approve: async (id: string, dto: unknown) => { calls.approve = { id, dto }; return dto; },
      reject: async (id: string, dto: unknown) => { calls.reject = { id, dto }; return dto; },
    } as never,
    { getPermissionCodesForUser: async () => new Set(options.grantedCodes) } as never,
  );
  return { controller, calls };
}

test('Finding 4: a Technician (no leave.approve) listing leave is forced to their own employeeId', async () => {
  const { controller, calls } = makeController({ grantedCodes: ['leave.read', 'leave.create'] });
  await controller.findAll({ id: 'technician-1' } as never, 'someone-elses-id', undefined);
  assert.equal((calls.findAll as { employeeId?: string }).employeeId, 'technician-1');
});

test('Finding 4: an unfiltered list request from a Technician still resolves to only their own employeeId', async () => {
  const { controller, calls } = makeController({ grantedCodes: ['leave.read', 'leave.create'] });
  await controller.findAll({ id: 'technician-1' } as never, undefined, undefined);
  assert.equal((calls.findAll as { employeeId?: string }).employeeId, 'technician-1');
});

test('Finding 4: an HR Officer (leave.approve) can list another employee\'s leave requests', async () => {
  const { controller, calls } = makeController({ grantedCodes: ['leave.read', 'leave.approve'] });
  await controller.findAll({ id: 'hr-1' } as never, 'technician-1', undefined);
  assert.equal((calls.findAll as { employeeId?: string }).employeeId, 'technician-1');
});

test('Finding 4: a Technician reading their OWN leave request by id succeeds', async () => {
  const { controller, calls } = makeController({ grantedCodes: ['leave.read'] });
  calls.findOneResult = { id: 'leave-1', employeeId: 'technician-1' };
  const result = await controller.findOne('leave-1', { id: 'technician-1' } as never);
  assert.equal((result as { id: string }).id, 'leave-1');
});

test('Finding 4: a Technician attempting to read ANOTHER employee\'s leave request by id is rejected', async () => {
  const { controller, calls } = makeController({ grantedCodes: ['leave.read'] });
  calls.findOneResult = { id: 'leave-1', employeeId: 'someone-else' };
  await assert.rejects(() => controller.findOne('leave-1', { id: 'technician-1' } as never));
});

test('Finding 4: create() ignores a client-supplied employeeId/createdBy for a non-elevated caller', async () => {
  const { controller, calls } = makeController({ grantedCodes: ['leave.read', 'leave.create'] });
  await controller.create(
    { employeeId: 'someone-else', createdBy: 'someone-else', type: 'annual', startDate: '2026-01-01', endDate: '2026-01-02', days: 1 } as never,
    { id: 'technician-1' } as never,
  );
  const dto = calls.create as { employeeId: string; createdBy: string };
  assert.equal(dto.employeeId, 'technician-1');
  assert.equal(dto.createdBy, 'technician-1');
});

test('Finding 4: create() lets an elevated (leave.approve) caller file on behalf of a named employee, but createdBy is still the real caller', async () => {
  const { controller, calls } = makeController({ grantedCodes: ['leave.read', 'leave.create', 'leave.approve'] });
  await controller.create(
    { employeeId: 'technician-1', createdBy: 'ignored', type: 'annual', startDate: '2026-01-01', endDate: '2026-01-02', days: 1 } as never,
    { id: 'hr-1' } as never,
  );
  const dto = calls.create as { employeeId: string; createdBy: string };
  assert.equal(dto.employeeId, 'technician-1');
  assert.equal(dto.createdBy, 'hr-1');
});

test('Finding 4: approve()/reject() derive reviewedBy from the authenticated caller, never the request body', async () => {
  const { controller, calls } = makeController({ grantedCodes: ['leave.read', 'leave.approve'] });
  await controller.approve('leave-1', { payrollTreatment: 'paid', reviewedBy: 'spoofed' } as never, { id: 'hr-1' } as never);
  assert.equal((calls.approve as { dto: { reviewedBy: string } }).dto.reviewedBy, 'hr-1');

  await controller.reject('leave-2', { reviewedBy: 'spoofed' } as never, { id: 'hr-1' } as never);
  assert.equal((calls.reject as { dto: { reviewedBy: string } }).dto.reviewedBy, 'hr-1');
});
