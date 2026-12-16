import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';
import { AdjustmentDirection } from '../entities/stock-adjustment.entity';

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

  // claude_prompt.txt ("Implement stock increase support in the existing
  // Inventory Stock Adjustments feature"), requirement 1: distinguishes
  // increase from decrease. Optional, not required -- requirement 2
  // ("preserve ... existing API compatibility where practical"): every
  // caller of this endpoint before this round had no way to send this
  // field at all, and all of them were requesting a reduction (the only
  // operation that existed); omitting it still means "decrease" (the
  // service defaults it the same way, see createAdjustment()), so no
  // existing caller breaks. An explicit, invalid string (anything other
  // than 'increase'/'decrease') is still rejected by `@IsEnum` below --
  // only OMISSION is backward-compatible, not an arbitrary value.
  @IsOptional()
  @IsEnum(AdjustmentDirection)
  direction?: AdjustmentDirection;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateStockAdjustmentLineDto)
  lines!: CreateStockAdjustmentLineDto[];
}
