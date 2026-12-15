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