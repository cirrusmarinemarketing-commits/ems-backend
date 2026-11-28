import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, Length } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export enum PoStatus {
  DRAFT = 'draft',
  SENT = 'sent',
  CONFIRMED = 'confirmed',
  PARTIALLY_RECEIVED = 'partially_received',
  RECEIVED = 'received',
  CANCELLED = 'cancelled',
}

// subtotal/tax_amount/total are deliberately absent (see entity comment).
// status here only accepts the pre-receiving workflow values -- once any
// line receives stock, procurement.sync_po_status_from_receiving takes over
// and moves it to partially_received/received itself.
export class CreatePurchaseOrderDto {
  @IsString()
  number: string;

  @IsOptional()
  @IsUuidLike()
  supplierId?: string;

  @IsOptional()
  @IsEnum(PoStatus)
  status?: PoStatus;

  @IsDateString()
  orderDate: string;

  @IsOptional()
  @IsDateString()
  expectedDate?: string;

  @IsOptional()
  @IsDateString()
  receivedDate?: string;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @IsOptional()
  @IsNumber()
  taxRate?: number;

  @IsOptional()
  @IsUuidLike()
  projectId?: string;

  @IsOptional()
  @IsUuidLike()
  awardedFromQuoteRequestId?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsUuidLike()
  createdBy: string;
}
