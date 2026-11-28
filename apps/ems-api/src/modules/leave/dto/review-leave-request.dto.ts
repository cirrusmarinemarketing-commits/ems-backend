import { IsEnum, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

export enum LeavePayrollTreatment {
  PAID = 'paid',
  UNPAID = 'unpaid',
}

// The approval action -- the only place payrollTreatment can ever be set,
// and only an Accountant/authorized reviewer calls it, never the requesting
// employee. Required (not optional): "Only APPROVED leave should affect
// payroll" means every approval must make this decision explicit.
export class ApproveLeaveRequestDto {
  @IsEnum(LeavePayrollTreatment)
  payrollTreatment: LeavePayrollTreatment;

  @IsOptional()
  @IsString()
  reviewNote?: string;

  @IsUuidLike()
  reviewedBy: string;
}

export class RejectLeaveRequestDto {
  @IsOptional()
  @IsString()
  reviewNote?: string;

  @IsUuidLike()
  reviewedBy: string;
}
