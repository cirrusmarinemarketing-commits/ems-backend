import { IsArray, IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';
import { ScheduledJobPriority, ScheduledJobStatus } from './create-scheduled-job.dto';

// chk_scheduled_jobs_actual_end_after_start (actual_end_time >=
// actual_start_time whenever both are set) is enforced by the DB, not
// duplicated here.
export class UpdateScheduledJobDto {
  @IsOptional()
  @IsString()
  jobNumber?: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  jobType?: string;

  @IsOptional()
  @IsEnum(ScheduledJobPriority)
  priority?: ScheduledJobPriority;

  @IsOptional()
  @IsEnum(ScheduledJobStatus)
  status?: ScheduledJobStatus;

  @IsOptional()
  @IsDateString()
  scheduledDate?: string;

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
  // Requirement 3.2: same semantics as create-scheduled-job.dto.ts's own
  // field.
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
}
