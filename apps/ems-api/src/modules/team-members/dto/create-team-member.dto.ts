import { IsDateString, IsEmail, IsEnum, IsInt, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';
import { AccessScope, EmploymentType } from '../../../common/enums/user.enums';

export class CreateTeamMemberDto {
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
  @IsString()
  department?: string;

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

  // [Restore access_scope...] `profile` is never accepted as a text value
  // here -- it's only ever set via the new upload-photo endpoint (decision
  // 3), which writes the stored path itself.
  @IsOptional()
  @IsEnum(AccessScope)
  accessScope?: AccessScope | null;

  // [Employee CRUD closure] The company's employee number -- optional, a
  // positive integer, enforced unique by TeamMemberService catching the
  // violation, not pre-checked-then-raced here.
  @IsOptional()
  @IsInt()
  @Min(1)
  employeeCode?: number;

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 2: optional -- a person may be created with no configured
  // rate at all (requirement 9's explicit "employees whose rate has not
  // been configured" case). Enforced non-negative at the DB level
  // (chk_employees_hourly_cost_rate_non_negative); mirrored here so an
  // obviously-invalid value is rejected with a clean 400 before it ever
  // reaches the database.
  @IsOptional()
  @IsNumber()
  @Min(0)
  hourlyCostRate?: number;

  // [Adapt ems-backend to the new core.users schema] No longer conditional
  // on newUserAccount (that concept is gone) -- assigns one role to the
  // new person in the same transaction as their creation. The role must
  // exist (400 otherwise), checked in TeamMemberService.create.
  @IsOptional()
  @IsUuidLike()
  roleId?: string;

  @IsUuidLike()
  createdBy: string;
}
