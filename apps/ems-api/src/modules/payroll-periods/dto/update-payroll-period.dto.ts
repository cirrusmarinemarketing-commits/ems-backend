import { IsOptional, IsString } from 'class-validator';

// period_start/period_end are immutable after creation -- changing the dates
// of a period that may already have calculated payroll_records against it
// would silently invalidate those records' pay_period_start/end. Create a
// new period instead.
export class UpdatePayrollPeriodDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
