import { IsNumber, IsOptional, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

// quantity is a DELTA -- "issue this many more right now", not the running
// total. The service adds it to whatever's already been issued, so calling
// this twice (e.g. 6 now, 4 later because the first batch wasn't enough) is
// exactly the "top-up issuance against the same line" the design supports
// (INVENTORY_PARTS_PROPOSAL.md §4) -- the DB's chk_job_parts_issued_within_
// requested still caps the running total at quantity_requested regardless of
// how many separate issue calls got you there.
//
// [v64 — Job Parts Stock Integration] warehouseId is optional here at the
// DTO/wire-format level -- whether it's actually required depends on
// whether this Job Part is catalog-linked (JobPartService.issue()
// enforces that, since it needs the row's own itemId to decide, which the
// DTO layer can't see). A custom (non-catalog) Job Part never needs one.
// A catalog-linked one already issued from a warehouse doesn't need it
// repeated on a top-up call either -- the service reuses the stored value
// and only requires this field on the FIRST issuance.
export class IssueJobPartDto {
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
