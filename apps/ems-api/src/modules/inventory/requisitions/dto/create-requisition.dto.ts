import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 4: requestedBy is resolved server-side from the
// authenticated caller (RequisitionsController), never trusted from the
// request body -- not a field here. No requisitionNo/warehouseId/lotId --
// the new design has no requisition number and no warehouse/lot choice
// at request time (lot is picked by FIFO automatically); no
// unitPriceSnapshot field either -- the service reads the part's current
// master price itself at creation time, it is never client-supplied.
export class CreateRequisitionLineDto {
  @IsUuidLike()
  partId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  quantity: number;
}

export class CreateRequisitionDto {
  @IsOptional()
  @IsUuidLike()
  workOrderId?: string;

  @IsOptional()
  @IsString()
  evidenceImagePath?: string;

  // claude_prompt.txt ("v232 -- Inventory Requisition Expected Return
  // Date"): optional on create, matching evidenceImagePath's own
  // established optional-field pattern on this DTO -- "preserve existing
  // behavior when the field is omitted or null" for every existing
  // caller that never sends it.
  @IsOptional()
  @IsDateString()
  expectedReturnDate?: string;

  // claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
  // Implementation (Phase 1)"): optional, same pattern as
  // evidenceImagePath/expectedReturnDate above -- borrowerName is a
  // plain descriptive field, never a substitute for requestedBy, which
  // the controller continues to resolve exclusively from the
  // authenticated JWT user and which is not, and must never become, a
  // field on this DTO.
  @IsOptional()
  @IsString()
  borrowerName?: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateRequisitionLineDto)
  lines!: CreateRequisitionLineDto[];
}
