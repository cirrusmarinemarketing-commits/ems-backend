import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 1: returnedBy is resolved server-side from the
// authenticated caller (ReturnsController), never trusted from the
// request body -- not a field here. Same shape as
// CreateRequisitionDto/CreateRequisitionLineDto (Round 2).
export class CreateReturnLineDto {
  @IsUuidLike()
  requisitionLineId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  quantity: number;
}

export class CreateReturnDto {
  @IsOptional()
  @IsString()
  evidenceImagePath?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateReturnLineDto)
  lines!: CreateReturnLineDto[];
}
