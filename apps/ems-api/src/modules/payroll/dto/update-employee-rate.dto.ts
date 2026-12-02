import { IsNumber, IsOptional, Min } from 'class-validator';

// [Employee Salary Data Migration, Backend API and Authorization,
// claude_prompt.txt] Backing DTO for the Flutter-compatibility route
// `PATCH /payroll/employees/:employeeId/rate` -- mirrors exactly the two
// fields `PayrollService.updateEmployeeRate()` (cirrus-ems-app) sends,
// `{hourlyRate?, salary?}`. Deliberately has no `effectiveDate`/
// `compensationType`/`createdBy` fields: the controller derives those
// itself (today's date, 'hourly'/'salary' from which field is present, and
// the authenticated caller) rather than trusting the client for any of
// them -- this endpoint only ever creates a brand-new effective-dated
// hr.compensation row, never updates one.
export class UpdateEmployeeRateDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  hourlyRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salary?: number;
}
