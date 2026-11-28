import { BadRequestException } from '@nestjs/common';

export interface WorkTargetIds {
  projectId?: string | null;
  workOrderId?: string | null;
  scheduledJobId?: string | null;
  taskId?: string | null;
}

function countTargets(ids: WorkTargetIds): number {
  return [ids.projectId, ids.workOrderId, ids.scheduledJobId, ids.taskId].filter(
    (v) => v !== undefined && v !== null,
  ).length;
}

// hr.work_assignments and hr.work_sessions both use this "exactly one of
// four independent nullable FKs" pattern (DATABASE_V3.md §31) instead of a
// polymorphic FK, matching the precedent set by operations.technician_reports
// -- enforced for real by a Postgres CHECK (num_nonnulls(...) = 1). This
// turns a violation into a readable 400 before the query even runs.
export function assertExactlyOneWorkTarget(ids: WorkTargetIds): void {
  if (countTargets(ids) !== 1) {
    throw new BadRequestException('exactly one of projectId, workOrderId, scheduledJobId, taskId is required');
  }
}

// hr.work_progress_updates allows zero-or-one work target -- a progress note
// doesn't have to be tied to a specific work item.
export function assertAtMostOneWorkTarget(ids: WorkTargetIds): void {
  if (countTargets(ids) > 1) {
    throw new BadRequestException('at most one of projectId, workOrderId, scheduledJobId, taskId may be set');
  }
}
