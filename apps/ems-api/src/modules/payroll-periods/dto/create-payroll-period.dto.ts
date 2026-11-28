import { IsDateString, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

export class CreatePayrollPeriodDto {
  @IsString()
  name: string;

  @IsDateString()
  periodStart: string;

  @IsDateString()
  periodEnd: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsUuidLike()
  createdBy: string;
}
