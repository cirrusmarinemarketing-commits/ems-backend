import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TechnicianReportService } from './technician-reports.service';

// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirement 2 items 8/9: "Replace the hardcoded DEFAULT_LABOR_RATE = 300
// ... with the actual employee-specific rate" and "define consistent
// handling for employees whose rate has not been configured... make the
// fallback identifiable." Harness shape (repository.manager.query /
// workSessionService / workingScheduleService fakes) matches this
// module's own existing technician-reports-scheduled-job.spec.ts
// precedent exactly, extended only with `hourlyCostRate` on the fake
// teamMemberService.findOne() result.

const session = {
  id: 'session-1',
  userId: 'tech-1',
  workOrderId: 'wo-1',
  scheduledJobId: null,
  startedAt: new Date('2026-12-01T08:00:00Z'),
  checkInAt: new Date('2026-12-01T08:00:00Z'),
  checkOutAt: new Date('2026-12-01T10:00:00Z'),
  jobStatusAtCheckout: 'completed',
};

function makeService(hourlyCostRate: number | null) {
  let saved: Record<string, unknown> | null = null;
  const repository = {
    manager: { query: async () => [] }, // assertNoExistingReportForSession: no conflicting report
    findOne: async () => null,
    create: (value: Record<string, unknown>) => value,
    save: async (value: Record<string, unknown>) => {
      saved = value;
      return value;
    },
  };
  const workSessionService = {
    findOne: async () => session,
    findAll: async () => [session],
  };
  const teamMemberService = {
    findOne: async () => ({ id: 'tech-1', name: 'Test Technician', accessScope: null, hourlyCostRate }),
  };
  const service = new TechnicianReportService(
    repository as never,
    teamMemberService as never,
    workSessionService as never,
    { findAsOf: async () => ({ hoursPerDay: 8 }) } as never,
    {} as never,
  );
  return { service, getSaved: () => saved };
}

test('create: a technician with a configured rate gets their own real rate on the report, not the fallback', async () => {
  const { service, getSaved } = makeService(450);
  await service.create('tech-1', 'creator-1', {
    workOrderId: 'wo-1',
    workType: 'service',
    workDescription: 'fixed the thing',
  } as never);

  const saved = getSaved();
  assert.equal(saved?.laborRate, '450.00');
  assert.equal(saved?.laborRateIsFallback, false);
});

test('create: two technicians with DIFFERENT configured rates each get their own rate on their own report', async () => {
  const { service: serviceA, getSaved: savedA } = makeService(300);
  const { service: serviceB, getSaved: savedB } = makeService(600);

  await serviceA.create('tech-1', 'creator-1', { workOrderId: 'wo-1', workType: 'service', workDescription: 'a' } as never);
  await serviceB.create('tech-1', 'creator-1', { workOrderId: 'wo-1', workType: 'service', workDescription: 'b' } as never);

  assert.equal(savedA()?.laborRate, '300.00');
  assert.equal(savedB()?.laborRate, '600.00');
});

test('create: a technician with NO configured rate falls back to the standard rate, explicitly marked as a fallback', async () => {
  const { service, getSaved } = makeService(null);
  await service.create('tech-1', 'creator-1', {
    workOrderId: 'wo-1',
    workType: 'service',
    workDescription: 'fixed the thing',
  } as never);

  const saved = getSaved();
  assert.equal(saved?.laborRate, '300.00', 'DEFAULT_LABOR_RATE is still 300 -- existing report calculations are preserved');
  assert.equal(saved?.laborRateIsFallback, true, 'the fallback must be identifiable, not silently indistinguishable from a real rate');
});

test('update: an Admin-supplied laborRate correction clears the fallback flag -- it is no longer "the fallback" once explicitly set', async () => {
  let capturedPatch: Record<string, unknown> | undefined;
  const reportRow = {
    id: 'report-1',
    technicianId: 'tech-1',
    startTime: session.startedAt,
    endTime: session.checkOutAt,
    laborRateIsFallback: true,
  };
  const repository = {
    manager: { query: async () => [] },
    findOne: async () => reportRow,
    update: async (_criteria: unknown, patch: Record<string, unknown>) => {
      capturedPatch = patch;
    },
  };
  const service = new TechnicianReportService(
    repository as never,
    { findOne: async () => ({ id: 'tech-1', name: 'Test Technician', hourlyCostRate: null }) } as never,
    {} as never,
    {} as never,
    {} as never,
  );

  await service.update('report-1', { laborRate: 999 } as never);

  assert.equal(capturedPatch?.laborRate, '999');
  assert.equal(capturedPatch?.laborRateIsFallback, false);
});
