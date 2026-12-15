import { IsArray, IsBoolean, IsDateString, IsEnum, IsNumber, IsOptional, IsString, ValidateIf } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';
import {
  JobSystem,
  WorkOrderPriority,
  WorkOrderStatus,
  WorkOrderType,
} from './create-work-order.dto';

export class UpdateWorkOrderDto {
  @IsOptional()
  @IsString()
  number?: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(WorkOrderType)
  type?: WorkOrderType;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsEnum(JobSystem)
  jobSystem?: JobSystem | null;

  @IsOptional()
  @IsEnum(WorkOrderPriority)
  priority?: WorkOrderPriority;

  @IsOptional()
  @IsEnum(WorkOrderStatus)
  status?: WorkOrderStatus;

  @IsOptional()
  @IsUuidLike()
  assetId?: string;

  @IsOptional()
  @IsUuidLike()
  projectId?: string;

  @IsOptional()
  @IsUuidLike()
  assignedTo?: string;

  @IsOptional()
  @IsArray()
  @IsUuidLike({ each: true })
  technicianIds?: string[];

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 1: same semantics as create-work-order.dto.ts's own field.
  @IsOptional()
  @IsArray()
  @IsUuidLike({ each: true })
  quotationIds?: string[];

  @IsOptional()
  @IsUuidLike()
  requestedBy?: string;

  @IsOptional()
  @IsDateString()
  scheduleStart?: string;

  @IsOptional()
  @IsDateString()
  scheduleEnd?: string;

  @IsOptional()
  @IsBoolean()
  billable?: boolean;

  @IsOptional()
  @IsDateString()
  completedDate?: string;

  @IsOptional()
  @IsNumber()
  estimatedHours?: number;

  @IsOptional()
  @IsNumber()
  actualHours?: number;

  @IsOptional()
  @IsNumber()
  estimatedCost?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}