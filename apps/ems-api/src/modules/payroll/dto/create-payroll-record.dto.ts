import { IsDateString, IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

export enum PayType {
  SALARY = 'salary',
  HOURLY = 'hourly',
  CONTRACTOR = 'contractor',
  BONUS = 'bonus',
  COMMISSION = 'commission',
}

// gross_pay/total_deductions/net_pay are GENERATED in the DB -- never
// accepted here. `status` is also absent: a new record always starts
// 'draft' (the DB column default); use the payroll-periods calculate action
// for the normal bulk-creation path, or the review/approve/pay actions on
// this module to move status forward.
export class CreatePayrollRecordDto {
  @IsUuidLike()
  employeeId: string;

  // [Request-body back-compat] The name itself is never stored anymore
  // (NormalizePersonNameCopies dropped hr.payroll_records.employee_name --
  // see PROGRESS_LOG.md v31); the response's employeeName always comes
  // from a live JOIN to core.users. This field is accepted-and-ignored
  // only so an unmigrated caller that still sends it (ems-frontend was not
  // searched/changed, per that task's own "not to change" list) does not
  // get rejected by the global ValidationPipe's forbidNonWhitelisted rule.
  @IsOptional()
  @IsString()
  employeeName?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  role?: string;

  @IsDateString()
  payPeriodStart: string;

  @IsDateString()
  payPeriodEnd: string;

  @IsDateString()
  payDate: string;

  @IsEnum(PayType)
  payType: PayType;

  @IsNumber()
  basicPay: number;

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

  @IsOptional()
  @IsUuidLike()
  payrollPeriodId?: string;

  // Set this to correct an already-paid/approved record instead of editing
  // it -- see hr.guard_payroll_finalization() (DATABASE_V3.md §31).
  @IsOptional()
  @IsUuidLike()
  adjustsRecordId?: string;

  @IsUuidLike()
  createdBy: string;
}
