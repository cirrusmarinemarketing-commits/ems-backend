import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

export enum LeaveType {
  ANNUAL = 'annual',
  SICK = 'sick',
  UNPAID = 'unpaid',
  MATERNITY = 'maternity',
  PATERNITY = 'paternity',
  EMERGENCY = 'emergency',
  OTHER = 'other',
}

// `type` here is the employee's own descriptive category -- it is NOT the
// payroll decision. "The employee requesting leave must NOT decide whether
// the leave is paid or unpaid" -- payrollTreatment is deliberately absent
// from this DTO; it can only be set by the review/approve action
// (ReviewLeaveRequestDto), never at creation. `status` is also absent: a
// new request always starts 'pending' (the DB column default).
export class CreateLeaveRequestDto {
  @IsUuidLike()
  employeeId: string;

  // [Request-body back-compat] The name itself is never stored anymore
  // (NormalizePersonNameCopies dropped hr.leave_requests.employee_name --
  // see PROGRESS_LOG.md v31); the response's employeeName always comes
  // from a live JOIN to core.users. This field is accepted-and-ignored
  // only so an unmigrated caller that still sends it (ems-frontend was not
  // searched/changed, per that task's own "not to change" list) does not
  // get rejected by the global ValidationPipe's forbidNonWhitelisted rule.
  @IsOptional()
  @IsString()
  employeeName?: string;

  @IsEnum(LeaveType)
  type: LeaveType;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @IsNumber()
  @Min(0.5)
  days: number;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsUuidLike()
  createdBy: string;
}
