import { IsArray, IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export enum ScheduledJobPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

export enum ScheduledJobStatus {
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  ON_HOLD = 'on_hold',
}

// jobType is a plain text column in schema.sql, not a Postgres enum --
// unlike work_orders.type, it's freeform (matches operations.scheduled_jobs
// exactly, not invented). No Technician Assignment fields here -- that's
// operations.scheduled_job_assignees, a separate join table with zero API
// surface today (see BACKEND_GAPS.md) -- deliberately not touched.
export class CreateScheduledJobDto {
  @IsString()
  jobNumber: string;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  jobType: string;

  @IsOptional()
  @IsEnum(ScheduledJobPriority)
  priority?: ScheduledJobPriority;

  @IsOptional()
  @IsEnum(ScheduledJobStatus)
  status?: ScheduledJobStatus;

  @IsDateString()
  scheduledDate: string;

  @IsOptional()
  @IsDateString()
  scheduledStartTime?: string;

  @IsOptional()
  @IsDateString()
  scheduledEndTime?: string;

  @IsOptional()
  @IsDateString()
  actualStartTime?: string;

  @IsOptional()
  @IsDateString()
  actualEndTime?: string;

  @IsOptional()
  @IsString()
  completionNotes?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsUuidLike()
  clientId?: string;

  @IsOptional()
  @IsString()
  clientName?: string;

  @IsOptional()
  @IsUuidLike()
  projectId?: string;

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 3.2: "ensure scheduled jobs created for a work order are
  // linked to that work order" -- a plain optional field, same pattern as
  // projectId/clientId above. Not validated against operations.work_orders
  // existing here (ScheduledJobService.create() is a bare repository
  // insert, same as before this round) -- an invalid id surfaces as a
  // clean FK-violation 409 via the existing rethrowDbError() path, same
  // treatment every other FK column on this DTO already gets.
  @IsOptional()
  @IsUuidLike()
  workOrderId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredSkills?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredEquipment?: string[];

  @IsOptional()
  @IsString()
  recurringPattern?: string;

  @IsUuidLike()
  createdBy: string;
}
