import { IsArray, IsBoolean, IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';
import { JobCodeField } from '../../work-orders/dto/job-code.decorator';
import { WorkOrderPriority, WorkOrderStatus } from '../../work-orders/dto/create-work-order.dto';

// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 2: same fields as CreateProjectWorkOrderDto, all optional.
export class UpdateProjectWorkOrderDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  // claude_prompt.txt ("Backend Fix -- Work Order Legacy Column Mapping &
  // Vessel Abbreviation DTO"), Issue 1 item 4: `workTypeId` removed -- see
  // create-project-work-order.dto.ts's own updated comment for why.
  @IsOptional()
  @IsUuidLike()
  jobSystemId?: string;

  @IsOptional()
  @IsUuidLike()
  jobActionId?: string;

  @JobCodeField({ blankAsNull: true })
  jobCode?: string | null;

  @IsOptional()
  @IsEnum(WorkOrderPriority)
  priority?: WorkOrderPriority;

  @IsOptional()
  @IsEnum(WorkOrderStatus)
  status?: WorkOrderStatus;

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
  @IsString()
  notes?: string;

  @IsOptional()
  @IsArray()
  @IsUuidLike({ each: true })
  technicianIds?: string[];
}
