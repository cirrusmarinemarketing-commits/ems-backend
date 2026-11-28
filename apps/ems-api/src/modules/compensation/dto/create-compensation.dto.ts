import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

export enum CompensationType {
  SALARY = 'salary',
  HOURLY = 'hourly',
  CONTRACTOR = 'contractor',
  COMMISSION = 'commission',
}

export enum PaymentFrequency {
  MONTHLY = 'monthly',
  BIWEEKLY = 'biweekly',
  WEEKLY = 'weekly',
  HOURLY = 'hourly',
}

export class CreateCompensationDto {
  @IsUuidLike()
  employeeId: string;

  @IsEnum(CompensationType)
  compensationType: CompensationType;

  @IsNumber()
  @Min(0)
  baseSalary: number;

  @IsOptional()
  @IsEnum(PaymentFrequency)
  paymentFrequency?: PaymentFrequency;

  @IsDateString()
  effectiveDate: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsUuidLike()
  createdBy: string;
}
