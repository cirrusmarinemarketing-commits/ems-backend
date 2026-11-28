import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, Length } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';
import { DiscountType, InvoiceStatus } from './create-invoice.dto';

// status here covers the direct-write transitions this app is actually
// responsible for (draft -> sent, -> cancelled, or manually marking
// 'overdue' once due_date has passed -- a calendar fact no trigger
// recomputes). sales.sync_invoice_status_from_payments still owns the
// sent/partially_paid <-> paid promotion driven by SUM(sales.payments.amount)
// once a payment is inserted (see payments module) -- see entity comment.
export class UpdateInvoiceDto {
  @IsOptional()
  @IsString()
  number?: string;

  @IsOptional()
  @IsEnum(InvoiceStatus)
  status?: InvoiceStatus;

  @IsOptional()
  @IsUuidLike()
  clientId?: string;

  @IsOptional()
  @IsString()
  clientName?: string;

  @IsOptional()
  @IsString()
  clientEmail?: string;

  @IsOptional()
  @IsString()
  clientAddress?: string;

  @IsOptional()
  @IsDateString()
  issueDate?: string;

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
}
