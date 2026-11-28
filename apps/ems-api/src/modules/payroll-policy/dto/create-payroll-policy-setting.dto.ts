import { ArrayNotEmpty, IsArray, IsDateString, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

// All rates are optional -- "Do not invent Thailand-specific legal rates if
// the current system does not already define them." Leaving a rate unset
// keeps that component excluded from the calculation engine (with a
// warning), rather than the API silently substituting a guessed default.
export class CreatePayrollPolicySettingDto {
  @IsDateString()
  effectiveDate: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  socialSecurityEmployeeRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  socialSecurityEmployerRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  socialSecuritySalaryCap?: number;

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  socialSecurityEligibleEmploymentTypes?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  overtimeRateMultiplier?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsUuidLike()
  createdBy: string;
}
