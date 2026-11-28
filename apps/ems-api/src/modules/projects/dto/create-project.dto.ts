import { IsDateString, IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

export enum ProjectStatus {
  PLANNING = 'planning',
  ACTIVE = 'active',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum ProjectPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

// `color` is required, matching the DB column (NOT NULL, no default) -- a
// UI color tag for the project, not a business field.
export class CreateProjectDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ProjectStatus)
  status?: ProjectStatus;

  @IsOptional()
  @IsEnum(ProjectPriority)
  priority?: ProjectPriority;

  @IsString()
  color: string;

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
  // Task 2: all four optional, same as every other optional field above --
  // a project does not have to name a vessel or berth dates.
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

  // claude_prompt.txt ("Backend phase 2 of the ship-repair project
  // system"), Part 2: moved here from CreateVesselDto -- a vessel has many
  // projects/visits, each with its own owner name.
  @IsOptional()
  @IsString()
  ownerName?: string;

  @IsUuidLike()
  createdBy: string;
}
