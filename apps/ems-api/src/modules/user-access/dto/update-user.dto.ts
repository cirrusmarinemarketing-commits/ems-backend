import { IsBoolean, IsDateString, IsEmail, IsEnum, IsInt, IsNumber, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { AccessScope, EmploymentType } from '../../../common/enums/user.enums';
import { IsUuidLike } from '../../../common/is-uuid-like';

// [Adapt ems-backend to the new core.users schema, claude_prompt.txt]
// `username` can be changed here too (409 on duplicate, same mechanism as
// employeeCode's existing 409 and UpdateTeamMemberDto's own username
// field). `password` here is a direct admin-set/replace, not a "forgot
// password" flow -- blank/omitted keeps the current one (the frontend
// omits the field entirely, same convention as every other optional field).
export class UpdateUserDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  username?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  // [Add Nickname to Existing User Profile Create/Update Workflow,
  // claude_prompt.txt] core.user_profiles.nickname VARCHAR(100) NULL.
  // Omitted (undefined) -> left unchanged; explicit null -> cleared; a
  // non-empty string -> updated; an empty string normalizes to null, the
  // same way `email` below does (`dto.email || null`) -- see
  // updateUser()'s own handling for why this field follows email's
  // convention rather than phone/address/city/country's plain pass-through.
  @IsOptional()
  @IsString()
  @MaxLength(100)
  nickname?: string | null;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

  @IsOptional()
  @IsString()
  department?: string;

  // [Company/department/role rules, claude_prompt.txt] Rule 5: "a system
  // account changes company directly ... (new endpoint or existing
  // update path)." Reuses this existing PATCH path. UserAccessService
  // rejects this when the account currently has a department -- that
  // case must go through the transfer flow instead.
  @IsOptional()
  @IsUuidLike()
  companyId?: string;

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
  // here -- only via the new upload/remove-photo endpoints (decision 3).
  @IsOptional()
  @IsEnum(AccessScope)
  accessScope?: AccessScope | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  employeeCode?: number | null;

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 2 item 7: same parity reasoning as create-user.dto.ts's
  // own field.
  @IsOptional()
  @IsNumber()
  @Min(0)
  hourlyCostRate?: number | null;
}
