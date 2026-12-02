import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { TechnicianReportService } from './technician-reports.service';

const session = {
  id: 'session-1',
  userId: 'user-1',
  workOrderId: null,
  scheduledJobId: 'schedule-1',
  startedAt: new Date('2026-12-01T08:00:00Z'),
  checkInAt: new Date('2026-12-01T08:00:00Z'),
  checkOutAt: new Date('2026-12-01T10:00:00Z'),
  jobStatusAtCheckout: 'completed',
};

function serviceFor(workSession: typeof session | null) {
  const workSessionService = {
    findOne: async () => workSession,
    findAll: async () => workSession ? [workSession] : [],
  };
  const service = new TechnicianReportService(
    {} as never,
    {} as never,
    workSessionService as never,
    {} as never,
    {} as never,
  );
  return service as any;
}

test('scheduled-job report session must be owned by the technician and match scheduledJobId', async () => {
  const service = serviceFor(session);
  assert.equal(
    await service.resolveSessionForReport('user-1', { scheduledJobId: 'schedule-1' }, 'session-1'),
    session,
  );
  await assert.rejects(
    () => service.resolveSessionForReport('user-1', { scheduledJobId: 'another-job' }, 'session-1'),
    (error: unknown) => error instanceof BadRequestException && /not linked to Scheduled Job/.test(error.message),
  );
  await assert.rejects(
    () => service.resolveSessionForReport('another-user', { scheduledJobId: 'schedule-1' }, 'session-1'),
    /does not belong to this technician/,
  );
});

test('a session without either field target is rejected instead of entering the attendance-based office path', async () => {
  const service = serviceFor(session);
  await assert.rejects(
    () => service.create('user-1', 'user-1', {
      workSessionId: 'session-1',
      workDescription: 'completed scheduled work',
      workType: 'service',
    } as never),
    (error: unknown) => error instanceof BadRequestException && /requires its matching/.test(error.message),
  );
});

test('scheduled-job submission persists the matched session and photo URLs as a field report', async () => {
  let saved: Record<string, unknown> | null = null;
  const repository = {
    manager: { query: async () => [{ id: 'user-1', name: 'Technician One' }] },
    findOne: async () => null,
    create: (value: Record<string, unknown>) => value,
    save: async (value: Record<string, unknown>) => { saved = value; return value; },
  };
  const workSessionService = {
    findOne: async () => session,
    findAll: async () => [session],
  };
  const service = new TechnicianReportService(
    repository as never,
    { findOne: async () => ({ id: 'user-1', name: 'Technician One', accessScope: 'hybrid' }) } as never,
    workSessionService as never,
    { findAsOf: async () => ({ hoursPerDay: 8 }) } as never,
    {} as never,
  );
  await service.create('user-1', 'user-1', {
    scheduledJobId: 'schedule-1',
    workSessionId: 'session-1',
    workDescription: 'completed scheduled work',
    workType: 'service',
    status: 'submitted',
    photos: [{ url: 'https://api.example/storage/files/report/photo.jpg' }],
  } as never);
  assert.ok(saved);
  assert.equal(saved?.reportKind, 'field');
  assert.equal(saved?.workOrderId, null);
  assert.equal(saved?.scheduledJobId, 'schedule-1');
  assert.equal(saved?.workSessionId, 'session-1');
  assert.deepEqual(saved?.photos, [{ url: 'https://api.example/storage/files/report/photo.jpg' }]);
});
