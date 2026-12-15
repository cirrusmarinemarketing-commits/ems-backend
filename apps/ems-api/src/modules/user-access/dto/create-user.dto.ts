
import {
  IsArray,
  ArrayUnique,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import { IsUuidLike } from '../../../common/is-uuid-like';
import {
  AccessScope,
  EmploymentType,
} from '../../../common/enums/user.enums';

export class CreateUserDto {
  // [Company/department/role rules, claude_prompt.txt] "Every account
  // belongs to a company." Optional at the DTO level, not because it is
  // optional in practice -- a department member's company is derived
  // server-side from the chosen department (the database trigger does
  // the same), so only an account with no department (a system account)
  // must actually supply this. UserAccessService enforces that.
  @IsOptional()
  @IsUuidLike()
  companyId?: string;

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

  // [Add Nickname to Existing User Profile Create/Update Workflow,
  // claude_prompt.txt] core.user_profiles.nickname VARCHAR(100) NULL --
  // same optional/nullable-on-create convention as departmentId/accessScope
  // above. Omitted or null both persist as NULL (see createUser()'s
  // `dto.nickname ?? null`).
  @IsOptional()
  @IsString()
  @MaxLength(100)
  nickname?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  // [Company/department/role rules, claude_prompt.txt] "Two account
  // types: department member... and system account (... no department)."
  // A department is no longer always required -- a system account
  // legitimately has none. `department` (legacy name/code lookup) is kept
  // for existing callers (PersonFormDialog, HrAccountFormDialog); new
  // callers should prefer `departmentId` below. Both optional; service
  // enforces "a system account has neither" / "a department member has
  // exactly one" together with companyId and roleIds.
  @IsOptional()
  @IsString()
  @MinLength(1)
  department?: string;

  // [Company/department/role rules, claude_prompt.txt] "Create-account
  // accepts companyId, departmentId (nullable) and roleIds." Preferred
  // over `department` (name/code) for new callers -- CreateAccountWizard
  // already has the department's real id from its own department list.
  @IsOptional()
  @IsUuidLike()
  departmentId?: string | null;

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

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 2 item 7: this route already manages core.employees data
  // (employeeCode/startDate/employmentType above), so it gets the same
  // field TeamMemberService's own create() does -- "same person fields on
  // both" (the entity comment's own documented parity principle).
  @IsOptional()
  @IsNumber()
  @Min(0)
  hourlyCostRate?: number;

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
