import { IsDateString, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';
import { ProjectPriority, ProjectStatus } from '../../projects/dto/create-project.dto';

// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 1: "mirror the existing CreateProjectDto/UpdateProjectDto
// (including color as the DB requires) plus ownerName, berthArrivalDate,
// berthDepartureDate, portName; vesselId and createdBy are NOT in the
// body." Every CreateProjectDto field except vesselId/createdBy -- those
// come from the URL path and the authenticated caller.
//
// claude_prompt.txt ("Reject empty names on the NEW DTOs only"):
// @IsNotEmpty() added to name -- legacy CreateProjectDto itself is NOT
// touched by this fix, only this new, vessel-nested DTO.
export class CreateVesselProjectDto {
  @IsString()
  @IsNotEmpty()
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
