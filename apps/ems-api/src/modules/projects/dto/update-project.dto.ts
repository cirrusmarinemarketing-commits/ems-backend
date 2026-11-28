import { IsDateString, IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';
import { ProjectPriority, ProjectStatus } from './create-project.dto';

// chk_projects_due_after_start (due_date >= start_date whenever both are
// set) is enforced by the DB, not duplicated here.
export class UpdateProjectDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ProjectStatus)
  status?: ProjectStatus;

  @IsOptional()
  @IsEnum(ProjectPriority)
  priority?: ProjectPriority;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsNumber()
  budget?: number;

  @IsOptional()
  @IsUuidLike()
  clientId?: string;

  // claude_prompt.txt ("Phase 1 of a new ship-repair project system"),
  // Task 2. chk_projects_berth_departure_after_arrival is enforced by the
  // DB, not duplicated here -- same convention as chk_projects_due_after_start
  // above.
  @IsOptional()
  @IsUuidLike()
  vesselId?: string;

  @IsOptional()
  @IsDateString()
  berthArrivalDate?: string;

  @IsOptional()
  @IsDateString()
  berthDepartureDate?: string;

  @IsOptional()
  @IsString()
  portName?: string;

  @IsOptional()
  @IsString()
  ownerName?: string;
}
