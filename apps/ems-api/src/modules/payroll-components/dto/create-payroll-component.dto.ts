import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

export enum PayrollComponentType {
  EARNING = 'earning',
  DEDUCTION = 'deduction',
}

export class CreatePayrollComponentDto {
  @IsString()
  code: string;

  @IsString()
  name: string;

  @IsEnum(PayrollComponentType)
  componentType: PayrollComponentType;

  @IsOptional()
  @IsBoolean()
  isStatutory?: boolean;

  @IsOptional()
  @IsString()
  description?: string;

  @IsUuidLike()
  createdBy: string;
}
