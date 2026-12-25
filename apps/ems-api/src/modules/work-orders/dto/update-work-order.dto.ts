import { IsArray, IsBoolean, IsDateString, IsEnum, IsNumber, IsOptional, IsString, ValidateIf } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';
import { JobCodeField } from './job-code.decorator';
import {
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

  // claude_prompt.txt ("Complete Work Order Job Classification Migration
  // -- Backend & Frontend"), section 2.2: `jobSystem` removed -- see
  // create-work-order.dto.ts's own updated comment.
  //
  // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
  // Order Integration"), Section 4: see create-work-order.dto.ts's own
  // comment -- same fields, same validation, same precedence over
  // `jobSystem`.
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUuidLike()
  jobSystemId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUuidLike()
  jobActionId?: string | null;

  @JobCodeField({ blankAsNull: true })
  jobCode?: string | null;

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