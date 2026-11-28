import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// claude_prompt.txt ("Round 10: Lots and suppliers"), Task 3: "List lots:
// paginated, newest first, searchable by lot number, PO number, and
// supplier name." `partId` is the pre-existing filter findAll() already
// had (Round 2) -- kept working exactly as before, since nothing here
// ordered removing it. Only `page` being present switches the response
// to the new paginated shape (same backward-compatible convention
// items.service.ts's own findAll() already established in Round 7) --
// the one existing caller with no params at all (Stock.tsx's ledger
// lot-name lookup) keeps getting a plain array, unchanged.
export class LotsQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsUuidLike()
  partId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}
