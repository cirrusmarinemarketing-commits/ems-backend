import { IsArray, IsBoolean, IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';
import { WorkOrderPriority, WorkOrderStatus } from '../../work-orders/dto/create-work-order.dto';

// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 2: "Create body: title, description, workTypeId, priority,
// status, scheduleStart, scheduleEnd, billable, notes, technicianIds. Do
// NOT accept number, type, createdBy or projectId in the body." projectId
// comes from the URL path, createdBy from the authenticated caller,
// number from the DB sequence, type is always 'other' -- none of those
// four fields exist on this DTO at all.
export class CreateProjectWorkOrderDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
  // Order Integration"), Section 5: DEPRECATED -- kept accepted for
  // backward compatibility (see WorkOrderService.
  // resolveJobSystemIdFromWorkTypeId()'s own comment); translated to
  // jobSystemId when jobSystemId itself isn't sent.
  @IsOptional()
  @IsUuidLike()
  workTypeId?: string;

  // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
  // Order Integration"), Section 4: the new, authoritative classification
  // inputs for this route too -- same fields/validation as
  // CreateWorkOrderDto's own.
  @IsOptional()
  @IsUuidLike()
  jobSystemId?: string;

  @IsOptional()
  @IsUuidLike()
  jobActionId?: string;

  @IsOptional()
  @IsEnum(WorkOrderPriority)
  priority?: WorkOrderPriority;

  @IsOptional()
  @IsEnum(WorkOrderStatus)
  status?: WorkOrderStatus;

  @IsDateString()
  scheduleStart: string;

  @IsDateString()
  scheduleEnd: string;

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
