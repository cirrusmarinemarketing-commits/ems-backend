import { IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

// Also a delta, same reasoning as IssueJobPartDto -- supports partial usage
// recorded across multiple calls as the job progresses.
//
// [Job Parts / Work-Order-Centric Usage, v31] teamMemberId/createdBy are
// now required -- "the fundamental rule... Technician-specific usage
// attribution is useful for audit/history." Each use() call now inserts a
// row into operations.job_part_usages (JobPartService.use()) rather than
// updating job_parts.quantity_used directly, so who performed it is no
// longer optional metadata -- it's the row's own identity. Multiple
// technicians calling use() against the SAME job_parts id (the shared,
// Work-Order-scoped line) is the intended, correct usage -- each call adds
// its own attributed row; the parent's quantity_used total is still kept
// in sync automatically by a DB trigger, unchanged in spirit from before.
export class UseJobPartDto {
  @IsNumber()
  @Min(0.001)
  quantity: number;

  @IsUuidLike()
  teamMemberId: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsUuidLike()
  createdBy: string;
}
