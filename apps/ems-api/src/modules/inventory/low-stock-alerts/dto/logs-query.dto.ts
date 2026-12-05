import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

// claude_prompt.txt ("v235"): same page/limit pagination convention as
// items-query.dto.ts -- "Implement pagination for logs if consistent
// with existing project conventions."
export class LowStockAlertLogsQueryDto {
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
