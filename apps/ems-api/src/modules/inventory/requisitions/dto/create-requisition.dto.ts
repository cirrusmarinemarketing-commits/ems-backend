import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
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
  @IsString()
  evidenceImagePath?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateRequisitionLineDto)
  lines!: CreateRequisitionLineDto[];
}
