import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// claude_prompt.txt ("Round 11: Stock adjustments"), Task 2: createdBy is
// resolved server-side from the authenticated caller (StockAdjustmentsController),
// never trusted from the request body -- not a field here. Each line
// names a lot and a part in that lot and a quantity to remove.
export class CreateStockAdjustmentLineDto {
  @IsUuidLike()
  lotId: string;

  @IsUuidLike()
  partId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  quantity: number;
}

export class CreateStockAdjustmentDto {
  @IsString()
  @IsNotEmpty()
  reason: string;

  @IsOptional()
  @IsString()
  evidenceImagePath?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateStockAdjustmentLineDto)
  lines!: CreateStockAdjustmentLineDto[];
}
