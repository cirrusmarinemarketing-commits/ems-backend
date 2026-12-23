import { IsArray, IsBoolean, IsDateString, IsEnum, IsNumber, IsOptional, IsString, ValidateIf } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';
import { JobCodeField } from './job-code.decorator';

export enum WorkOrderType {
  MAINTENANCE = 'maintenance',
  REPAIR = 'repair',
  INSPECTION = 'inspection',
  INSTALLATION = 'installation',
  OTHER = 'other',
  SERVICE = 'service',
  REBUILD = 'rebuild',
  ADDITIONAL_WORK = 'additional_work',
}

// claude_prompt.txt ("Complete Work Order Job Classification Migration --
// Backend & Frontend"), section 2.2: the legacy `JobSystem` enum and the
// `jobSystem` DTO field it backed are removed entirely -- "Remove the
// remaining legacy jobSystem compatibility bridge from application code
// and DTOs." jobSystemId/jobActionId (below) are the only classification
// inputs now; ems-frontend no longer sends `jobSystem` (updated in this
// same round -- see progress_log_v2.md).

export enum WorkOrderPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

export enum WorkOrderStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export class CreateWorkOrderDto {
  @IsString()
  number: string;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(WorkOrderType)
  type: WorkOrderType;

  // claude_prompt.txt ("Complete Work Order Job Classification Migration
  // -- Backend & Frontend"), section 2.2: the legacy `jobSystem` field
  // (DEPRECATED since Phase 2, kept only for the then-live ems-frontend
  // form) is removed -- that frontend has now moved to jobSystemId/
  // jobActionId (this same round), so the compatibility reason no longer
  // applies. A request still sending `jobSystem` is rejected by the
  // existing global ValidationPipe's forbidNonWhitelisted, same as any
  // other unrecognized field.
  //
  // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
  // Order Integration"), Section 4: the new, authoritative classification
  // inputs -- operations.job_systems.id / operations.job_actions.id.
  // Validated (exists + isActive) by WorkOrderService before being
  // written; see resolveClassificationPatch()/assertActiveForWorkOrder().
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUuidLike()
  jobSystemId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUuidLike()
  jobActionId?: string | null;

  @JobCodeField()
  jobCode?: string;

  @IsOptional()
  @IsEnum(WorkOrderPriority)
  priority?: WorkOrderPriority;

  @IsOptional()
  @IsEnum(WorkOrderStatus)
  status?: WorkOrderStatus;

  @IsOptional()
  @IsUuidLike()
  assetId?: string;

  @IsUuidLike()
  projectId: string;

  @IsOptional()
  @IsUuidLike()
  assignedTo?: string;

  @IsOptional()
  @IsArray()
  @IsUuidLike({ each: true })
  technicianIds?: string[];

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 1: same "complete desired collection when provided"
  // convention as technicianIds above -- the full set of sales.quotations
  // ids this Work Order should be linked to. Validated against
  // sales.quotations by WorkOrderService.syncQuotations() before applying.
  @IsOptional()
  @IsArray()
  @IsUuidLike({ each: true })
  quotationIds?: string[];

  @IsOptional()
  @IsUuidLike()
  requestedBy?: string;

  @IsDateString()
  scheduleStart: string;

  @IsDateString()
  scheduleEnd: string;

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

  @IsUuidLike()
  createdBy: string;
}