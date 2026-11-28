import { IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

// Descriptive/pre-commitment fields only -- no status, no quantity_issued/
// used/returned (those only ever move through the action endpoints:
// request/issue/use/return/cancel). The service additionally only allows
// this while status is 'planned' or 'requested' -- once Store has issued
// anything against the line, editing what was asked for stops making sense;
// use the action endpoints instead. That check is app-layer only (no DB
// trigger backs it, unlike the status state machine itself) -- flagged here
// since it's worth knowing which layer actually enforces what.
export class UpdateJobPartDto {
  // [Stock Reservations] Same field/meaning as CreateJobPartDto.warehouseId
  // -- settable here too because a part can legitimately be planned before
  // its warehouse is known, then pinned down in a later edit while it's
  // still 'planned'/'requested' (the same status gate this whole DTO is
  // already restricted to).
  @IsOptional()
  @IsUuidLike()
  warehouseId?: string;

  @IsOptional()
  @IsString()
  partName?: string;

  @IsOptional()
  @IsString()
  partNo?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  quantityRequested?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unitCost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unitSellPrice?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}
