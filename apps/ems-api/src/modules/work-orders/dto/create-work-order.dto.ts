import { IsArray, IsBoolean, IsDateString, IsEnum, IsNumber, IsOptional, IsString, ValidateIf } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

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

export enum JobSystem {
  OTHERS = 'others',
  ELECTRICAL_ELECTRONIC = 'electrical_electronic',
  GENERATOR_POWER = 'generator_power',
  WATER_MAKER = 'water_maker',
  PLUMBING = 'plumbing',
  COOLING = 'cooling',
  CLEANING = 'cleaning',
  ENGINE_ROOM_PUMPS_AUXILIARY = 'engine_room_pumps_auxiliary',
}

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

  // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
  // Order Integration"), Section 5: DEPRECATED -- kept, accepted, and
  // still honored (translated to jobSystemId when jobSystemId itself
  // isn't sent) ONLY because the live, deployed ems-frontend Work Order
  // form (ems-frontend/src/api/work-orders.ts,
  // .../WorkOrderFormDialog.tsx, confirmed by inspection) still sends
  // this field on every create/update today. This app's global
  // ValidationPipe has `forbidNonWhitelisted: true` (main.ts), so removing
  // this field outright would make that frontend's existing requests fail
  // with a 400 the moment this backend deploys -- Section 4's own
  // "preserve existing Work Order functionality" and Section 8's "frontend
  // changes remain a separate task" together rule that out. New clients
  // should send `jobSystemId` instead; see WorkOrderService.
  // resolveClassificationPatch() for the exact precedence (`jobSystemId`
  // always wins when both are sent).
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsEnum(JobSystem)
  jobSystem?: JobSystem | null;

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