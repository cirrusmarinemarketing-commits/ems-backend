import { IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export enum SupplierQuoteStatus {
  PENDING = 'pending',
  SUBMITTED = 'submitted',
  REVIEWED = 'reviewed',
  AWARDED = 'awarded',
  REJECTED = 'rejected',
}

// subtotal/tax_amount/total are deliberately absent: subtotal is
// trigger-maintained from supplier_quote_lines, tax_amount/total are
// GENERATED columns derived from subtotal + tax_rate.
export class CreateSupplierQuoteDto {
  @IsUuidLike()
  quoteRequestId: string;

  @IsUuidLike()
  supplierId: string;

  @IsOptional()
  @IsEnum(SupplierQuoteStatus)
  status?: SupplierQuoteStatus;

  @IsOptional()
  @IsDateString()
  submittedAt?: string;

  @IsOptional()
  @IsDateString()
  validUntil?: string;

  @IsOptional()
  @IsNumber()
  taxRate?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  deliveryDays?: number;

  @IsOptional()
  @IsString()
  paymentTerms?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  rating?: number;

  @IsOptional()
  @IsString()
  reviewNotes?: string;

  @IsUuidLike()
  createdBy: string;
}
