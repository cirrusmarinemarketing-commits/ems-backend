import { IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// total is GENERATED; quantity_received always starts at 0 (the DB column
// default) -- receiving happens only through the dedicated /receive action
// (see receive-purchase-order-line.dto.ts), never on create.
export class CreatePurchaseOrderLineDto {
  @IsUuidLike()
  purchaseOrderId: string;

  @IsOptional()
  @IsUuidLike()
  itemId?: string;

  @IsString()
  description: string;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsNumber()
  @Min(0)
  unitPrice: number;
}
