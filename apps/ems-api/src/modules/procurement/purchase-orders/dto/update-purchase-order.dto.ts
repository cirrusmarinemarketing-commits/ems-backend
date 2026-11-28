import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, Length } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';
import { PoStatus } from './create-purchase-order.dto';

// A direct status write to 'cancelled' is allowed here (cancelling is a
// deliberate header-level decision); moving TO partially_received/received
// by hand is pointless -- the receiving trigger will just overwrite it the
// next time a line changes -- but not blocked at the API layer, matching
// how every other trigger-maintained field in this app is handled (the DB
// is the actual authority, not a client-side restriction).
export class UpdatePurchaseOrderDto {
  @IsOptional()
  @IsString()
  number?: string;

  @IsOptional()
  @IsUuidLike()
  supplierId?: string;

  @IsOptional()
  @IsEnum(PoStatus)
  status?: PoStatus;

  @IsOptional()
  @IsDateString()
  orderDate?: string;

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
}
