import { IsDateString, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';
import { ProjectPriority, ProjectStatus } from '../../projects/dto/create-project.dto';

// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 1: same field set as CreateVesselProjectDto, all optional --
// vesselId and createdBy stay out of this body too (a project's vessel
// isn't reassigned through this route).
//
// claude_prompt.txt ("Reject empty names on the NEW DTOs only"):
// @IsNotEmpty() added to name, alongside @IsOptional() -- omitted is still
// fine, "" is now rejected.
export class UpdateVesselProjectDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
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
