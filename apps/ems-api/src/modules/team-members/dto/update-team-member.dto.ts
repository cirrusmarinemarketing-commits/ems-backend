import { IsBoolean, IsDateString, IsEmail, IsEnum, IsInt, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { AccessScope, EmploymentType } from '../../../common/enums/user.enums';

// [Adapt ems-backend to the new core.users schema, claude_prompt.txt]
// `status` no longer lives here -- the column is dropped entirely;
// activate/deactivate is now a plain `isActive` field, exposed through this
// same PATCH (TeamMemberController has no separate activate/deactivate
// route, same as before -- only the field name changed). `userId`/
// `newUserAccount` ("detach login" included) are gone -- there is no
// separate login concept left to attach/detach (decision 4). `username`
// can be changed here (409 on duplicate, same mechanism as employeeCode's
// existing 409). `password` is optional; a blank/omitted value keeps the
// current one -- the frontend omits the field entirely when blank (same
// convention as every other optional field here), so no decorator needs
// to special-case an empty string.
export class UpdateTeamMemberDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  username?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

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
  // here -- only via the new upload/remove-photo endpoints (decision 3).
  @IsOptional()
  @IsEnum(AccessScope)
  accessScope?: AccessScope | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  // [Employee CRUD closure] Same positive-integer rule as create -- but
  // also accepts an explicit `null` to clear a previously-set code
  // (class-validator's @IsOptional() skips the @IsInt()/@Min() checks for
  // both `undefined` -- omitted -- and `null` -- explicit clear).
  @IsOptional()
  @IsInt()
  @Min(1)
  employeeCode?: number | null;

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 2: same positive-rate rule as create -- but also accepts
  // an explicit `null` to clear a previously-configured rate back to "not
  // configured" (class-validator's @IsOptional() skips the @IsNumber()/
  // @Min() checks for both `undefined` -- omitted -- and `null` -- explicit
  // clear -- same existing convention as employeeCode immediately above).
  @IsOptional()
  @IsNumber()
  @Min(0)
  hourlyCostRate?: number | null;
}
