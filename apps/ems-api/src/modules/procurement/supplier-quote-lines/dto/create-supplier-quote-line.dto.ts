import { IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// total is deliberately absent -- GENERATED ALWAYS AS (quantity * unit_price).
export class CreateSupplierQuoteLineDto {
  @IsUuidLike()
  supplierQuoteId: string;

  @IsOptional()
  @IsUuidLike()
  quoteRequestLineId?: string;

  @IsString()
  description: string;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsString()
  unit: string;

  @IsNumber()
  @Min(0)
  unitPrice: number;

  @IsOptional()
  @IsString()
  notes?: string;
}
