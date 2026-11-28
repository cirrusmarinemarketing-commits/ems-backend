import { IsEnum } from 'class-validator';
import { JobStatusOutcome } from './check-out.dto';

// [Technician two-layer check-in flow audit/fix] Separate step after
// check-out, per the new target flow -- check-out itself no longer
// carries a job status (see CheckOutDto). Required here (not optional):
// this endpoint's only purpose is to set it.
export class ConfirmJobStatusDto {
  @IsEnum(JobStatusOutcome)
  jobStatus: JobStatusOutcome;
}
