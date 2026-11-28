import { IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

// [§35] "Update the job status after Job Check-out." Restricted to the
// subset of values valid on BOTH operations.work_order_status and
// operations.scheduled_job_status (see create-work-order.dto.ts /
// create-scheduled-job.dto.ts) -- 'open' (work orders only) is deliberately
// excluded since it has no meaning as a checkout outcome. Applied only when
// the session's target is a workOrderId or scheduledJobId; ignored for a
// project/task target, which has no "job status" concept.
//
// [Technician two-layer check-in flow audit/fix] Still defined here (kept
// exported for ConfirmJobStatusDto to reuse, not duplicated) but no longer
// a field on THIS dto -- see that field's own removal note below.
export enum JobStatusOutcome {
  IN_PROGRESS = 'in_progress',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export class CheckOutDto {
  // [§35] Job Check-out evidence -- same shape as CheckInDto's, stored in
  // the check_out_* columns instead of check_in_*.
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  accuracy?: number;

  @IsOptional()
  @IsString()
  selfieStorageKey?: string;

  // [Technician two-layer check-in flow audit/fix] `jobStatus` REMOVED from
  // this DTO -- "Check-out ... does NOT set job_status_at_checkout at this
  // step." Setting the job status is now its own separate step
  // (POST /work-sessions/:id/confirm-job-status, ConfirmJobStatusDto) that
  // only runs after check-out succeeds. A caller still sending `jobStatus`
  // in a check-out body now gets a 400 from the global forbidNonWhitelisted
  // ValidationPipe, rather than it being silently accepted and applied here.

  @IsOptional()
  @IsString()
  notes?: string;
}
