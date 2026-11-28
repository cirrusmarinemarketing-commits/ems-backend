import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

// claude_prompt.txt ("Round 11: Stock adjustments"), Task 3: backs the
// create form's picker -- "search lots and their lines (stock code,
// description, lot number, quantity remaining)." Same shape as
// supplier-lookup-query.dto.ts.
export class LotLinesSearchQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}
