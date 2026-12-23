import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsInt, IsISO8601, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';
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

  // Line discount in percent; ignored by the database totals when a total discount is set.
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;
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

  // Issuing company (core.companies); the invoice number is issued by the database when present.
  @IsOptional()
  @IsUuidLike()
  companyId?: string;

  // Days of credit; 0 means pay immediately.
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  creditDays?: number;

  // Payment due date (YYYY-MM-DD, 00:00 Bangkok time) or date-time with a time zone offset; stored next to creditDays and must agree with it when both are sent.
  @IsOptional()
  @IsISO8601({ strict: true })
  dueAt?: string;

  // Total discount in percent; takes priority over line discounts.
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateSaleLineDto)
  lines!: CreateSaleLineDto[];
}
