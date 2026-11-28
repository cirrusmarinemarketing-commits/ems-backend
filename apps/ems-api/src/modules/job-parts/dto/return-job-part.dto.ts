import { IsNumber, IsOptional, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

// Also a delta -- supports partial returns recorded across multiple calls.
// issuedBy, if given, updates the line's issued_by to whoever is processing
// THIS return -- that column doubles as "the Store staff operating the
// current stock transaction" (same role tool_checkouts.issued_by_id plays),
// not strictly "who originally issued it".
//
// [v64 — Job Parts Stock Integration] warehouseId is optional and normally
// unused: JobPartService.return() reuses the Job Part's own stored
// warehouseId (set at Issue time) automatically, never asking the caller
// to pick again. It's only actually consulted for a legacy row with no
// recorded warehouse (issued before this column existed) -- in that one
// case the service requires it, since the system genuinely doesn't know
// the real warehouse and must not guess one.
export class ReturnJobPartDto {
  @IsNumber()
  @Min(0.001)
  quantity: number;

  @IsOptional()
  @IsUuidLike()
  issuedBy?: string;

  @IsOptional()
  @IsUuidLike()
  warehouseId?: string;
}
