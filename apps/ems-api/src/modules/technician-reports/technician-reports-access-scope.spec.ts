import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { TechnicianReportService } from './technician-reports.service';
import { TeamMember } from '../team-members/entities/team-member.entity';

// [Restore access_scope, make it editable, add profile photo upload,
// claude_prompt.txt] "Unit tests ... for the restored guard behaviour"
// (rule 3) -- the two technician-reports.service.ts guards this task
// restores verbatim from the pre-v45 dist source. Both guards run
// immediately after `teamMemberService.findOne()`, before touching any of
// this service's other four constructor dependencies -- so every fake
// below but `teamMemberService` throws if it's ever actually called,
// proving the guard short-circuits exactly where it should rather than
// merely happening to not fail for some other reason.
function neverCalled(label: string) {
  return new Proxy(
    {},
    {
      get(_t, prop) {
        return (..._args: unknown[]) => {
          throw new Error(`${label}.${String(prop)} should not have been called -- the access-scope guard must short-circuit before this`);
        };
      },
    },
  );
}

function makeService(technician: Partial<TeamMember> | null) {
  const teamMemberService = {
    findOne: async () => (technician ? Object.assign(new TeamMember(), technician) : null),
  };
  return new TechnicianReportService(
    neverCalled('technicianReportRepository') as unknown as never,
    teamMemberService as unknown as never,
    neverCalled('workSessionService') as unknown as never,
    neverCalled('workingScheduleService') as unknown as never,
    neverCalled('dataSource') as unknown as never,
  );
}

function baseTechnician(accessScope: string | null): Partial<TeamMember> {
  return { id: 'tech-1', name: 'Test Technician', accessScope };
}

test('createOfficeReport: a field_only technician is rejected with the restored message', async () => {
  const service = makeService(baseTechnician('field_only'));
  await assert.rejects(
    () => service.create('tech-1', 'creator-1', { workDescription: 'did stuff' } as never),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.match((err as ForbiddenException).message, /field_only.*office report flow/);
      return true;
    },
  );
});

test('createOfficeReport: a hybrid technician is NOT rejected by the access-scope check (fails later, on a different dependency)', async () => {
  const service = makeService(baseTechnician('hybrid'));
  // Proves the guard passed: the failure that DOES occur is the next thing
  // this method does (resolveTodaysAttendanceWindow -> dataSource.query),
  // not a ForbiddenException -- if the access-scope guard had wrongly
  // fired, this would be a ForbiddenException instead.
  await assert.rejects(
    () => service.create('tech-1', 'creator-1', { workDescription: 'did stuff' } as never),
    (err: unknown) => !(err instanceof ForbiddenException),
  );
});

test('createOfficeReport: an office_only technician is NOT rejected by the access-scope check', async () => {
  const service = makeService(baseTechnician('office_only'));
  await assert.rejects(
    () => service.create('tech-1', 'creator-1', { workDescription: 'did stuff' } as never),
    (err: unknown) => !(err instanceof ForbiddenException),
  );
});

test('createOfficeReport: a null (unrestricted) access scope is NOT rejected by the access-scope check', async () => {
  const service = makeService(baseTechnician(null));
  await assert.rejects(
    () => service.create('tech-1', 'creator-1', { workDescription: 'did stuff' } as never),
    (err: unknown) => !(err instanceof ForbiddenException),
  );
});

test('create (Work-Order path): an office_only technician is rejected with the restored message', async () => {
  const service = makeService(baseTechnician('office_only'));
  await assert.rejects(
    () => service.create('tech-1', 'creator-1', { workOrderId: 'wo-1', workType: 'service', workDescription: 'fixed stuff' } as never),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.match((err as ForbiddenException).message, /office_only.*not a Work Order/);
      return true;
    },
  );
});

test('create (Work-Order path): a field_only technician is NOT rejected by the access-scope check', async () => {
  const service = makeService(baseTechnician('field_only'));
  await assert.rejects(
    () => service.create('tech-1', 'creator-1', { workOrderId: 'wo-1', workType: 'service', workDescription: 'fixed stuff' } as never),
    (err: unknown) => !(err instanceof ForbiddenException),
  );
});

test('create (Work-Order path): a missing technician is still a plain 404, not a ForbiddenException', async () => {
  const service = makeService(null);
  await assert.rejects(
    () => service.create('ghost', 'creator-1', { workOrderId: 'wo-1', workType: 'service', workDescription: 'x' } as never),
    (err: unknown) => err instanceof NotFoundException,
  );
});
