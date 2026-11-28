import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// GET /device-scans filters (claude_prompt.txt §5) -- paged, newest first.
// Same page/limit shape as StockLedgerQueryDto (the repo's existing paged-
// query convention).
export class QueryDeviceScansDto {
  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: 'from must be YYYY-MM-DD' })
  from?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: 'to must be YYYY-MM-DD' })
  to?: string;

  @IsOptional()
  @IsString()
  deviceUserCode?: string;

  @IsOptional()
  @IsString()
  teamMemberId?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  counted?: boolean;

  @IsOptional()
  @IsIn(['first_scan_not_in_entry_window'])
  flag?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  @Type(() => Number)
  limit?: number = 50;
}
