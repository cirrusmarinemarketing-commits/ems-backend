
import {
  IsArray,
  ArrayUnique,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
} from 'class-validator';

import { IsUuidLike } from '../../../common/is-uuid-like';
import {
  AccessScope,
  EmploymentType,
} from '../../../common/enums/user.enums';

export class CreateUserDto {
  @IsString()
  name: string;

  @IsString()
  @MinLength(1)
  username: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  // [HR module creation flows, claude_prompt.txt] "Every account must have
  // a department... Create-user: make department required." Previously
  // optional; a missing/empty value now fails DTO validation before
  // UserAccessService.resolveDepartmentId is ever reached (that method's
  // own "no department -> null" branch exists only for updateUser's
  // department-stays-unchanged case, unchanged here).
  @IsString()
  @MinLength(1)
  department: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsEnum(AccessScope)
  accessScope?: AccessScope | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  employeeCode?: number;

  // Legacy: support assigning a single role
  @IsOptional()
  @IsUuidLike()
  roleId?: string;

  // New: support assigning multiple roles
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  roleIds?: string[];
}
