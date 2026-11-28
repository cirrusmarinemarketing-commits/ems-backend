import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

// claude_prompt.txt ("Round 7"), Task 4: optional search + pagination for
// the new searchable line picker. `page` is the switch between the two
// response shapes `findAll()` can return -- omitted entirely (every
// existing caller today), the endpoint's behavior is byte-for-byte
// unchanged from before this task (a plain array, optionally still
// filtered by `search` if that alone is given). Only when `page` is
// present does the response become the paginated {data, pagination}
// shape, matching the convention stock-ledger's own query DTO already
// uses.
export class ItemsQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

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
