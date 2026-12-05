import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 2: createdBy is resolved server-side from the
// authenticated caller, not a field here. soldPrice is optional --
// "equal if unchanged" -- omitted means the current master price is used
// as both originalPrice and soldPrice.
export class CreateSaleLineDto {
  @IsUuidLike()
  partId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  quantity: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  soldPrice?: number;
}

export class CreateSaleDto {
  @IsString()
  @IsNotEmpty()
  customerName!: string;

  @IsOptional()
  @IsString()
  vesselName?: string;

  @IsOptional()
  @IsString()
  evidenceImagePath?: string;

  // claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
  // Implementation (Phase 1)"): optional, same pattern as vesselName/
  // evidenceImagePath above. note is deliberately independent of
  // vesselName -- a separate column, never read from or written into
  // the other; "Preserve existing vesselName behavior... Ensure the new
  // note field is independent of vesselName" is this task's own
  // explicit requirement.
  @IsOptional()
  @IsString()
  customerPhone?: string;

  @IsOptional()
  @IsString()
  customerTaxId?: string;

  @IsOptional()
  @IsString()
  customerAddress?: string;

  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateSaleLineDto)
  lines!: CreateSaleLineDto[];
}
