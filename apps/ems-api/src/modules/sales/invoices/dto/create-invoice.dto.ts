import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, Length } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export enum InvoiceStatus {
  DRAFT = 'draft',
  SENT = 'sent',
  PAID = 'paid',
  PARTIALLY_PAID = 'partially_paid',
  OVERDUE = 'overdue',
  CANCELLED = 'cancelled',
}

export enum DiscountType {
  PERCENT = 'percent',
  FIXED = 'fixed',
}

// subtotal/discount_amount/tax_amount/total are deliberately absent -- see
// entity comment. clientName is a required snapshot even when clientId is
// given (the API does not look it up for you, matching how every other
// snapshot field in this app works).
export class CreateInvoiceDto {
  @IsString()
  number: string;

  @IsOptional()
  @IsEnum(InvoiceStatus)
  status?: InvoiceStatus;

  @IsOptional()
  @IsUuidLike()
  clientId?: string;

  @IsString()
  clientName: string;

  @IsOptional()
  @IsString()
  clientEmail?: string;

  @IsOptional()
  @IsString()
  clientAddress?: string;

  @IsDateString()
  issueDate: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsEnum(DiscountType)
  discountType?: DiscountType;

  @IsOptional()
  @IsNumber()
  discountValue?: number;

  @IsOptional()
  @IsNumber()
  taxRate?: number;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @IsOptional()
  @IsUuidLike()
  projectId?: string;

  @IsOptional()
  @IsUuidLike()
  recurringTemplateId?: string;

  @IsOptional()
  @IsUuidLike()
  scheduledJobId?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsUuidLike()
  createdBy: string;
}
