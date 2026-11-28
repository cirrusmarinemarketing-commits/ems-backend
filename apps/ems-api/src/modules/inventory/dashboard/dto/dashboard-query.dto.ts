import { IsOptional, Matches } from 'class-validator';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 3: optional month filter (YYYY-MM); defaults to
// the current month in DashboardService when omitted.
export class DashboardQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month must be in YYYY-MM format' })
  month?: string;
}
