import { IsNumber, IsOptional, IsString } from 'class-validator';

// Status is deliberately absent -- moved only via the review/approve/pay
// action endpoints, never a raw PATCH. Editing any of these fields once the
// record is 'approved' or 'paid' is rejected by
// hr.guard_payroll_finalization() at the DB level regardless.
export class UpdatePayrollRecordDto {
  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  role?: string;

  @IsOptional()
  @IsNumber()
  basicPay?: number;

  @IsOptional()
  @IsNumber()
  overtime?: number;

  @IsOptional()
  @IsNumber()
  bonus?: number;

  @IsOptional()
  @IsNumber()
  commission?: number;

  @IsOptional()
  @IsNumber()
  allowances?: number;

  @IsOptional()
  @IsNumber()
  taxDeduction?: number;

  @IsOptional()
  @IsNumber()
  socialSecurity?: number;

  @IsOptional()
  @IsNumber()
  healthInsurance?: number;

  @IsOptional()
  @IsNumber()
  otherDeductions?: number;

  @IsOptional()
  @IsNumber()
  hoursWorked?: number;

  @IsOptional()
  @IsNumber()
  hourlyRate?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}
