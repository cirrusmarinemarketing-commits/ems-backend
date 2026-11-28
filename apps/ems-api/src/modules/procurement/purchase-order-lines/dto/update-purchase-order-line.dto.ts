import { IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// quantity_received is deliberately absent -- use
// POST /procurement/purchase-order-lines/:id/receive instead. Reassigning
// purchaseOrderId once any quantity has been received is rejected by
// procurement.guard_po_line_receiving (comes back as a 400).
export class UpdatePurchaseOrderLineDto {
  @IsOptional()
  @IsUuidLike()
  purchaseOrderId?: string;

  @IsOptional()
  @IsUuidLike()
  itemId?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  quantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unitPrice?: number;
}
