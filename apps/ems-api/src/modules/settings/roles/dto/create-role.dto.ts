import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export class CreateRoleDto {
  @IsString()
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  // [HR module creation flows, claude_prompt.txt] Defaults to false
  // (a department role) when omitted, matching the service's prior
  // hardcoded behaviour. Only an Owner/Admin may set this true --
  // enforced in RoleService.create(), not here (class-validator has no
  // caller-identity to check against).
  @IsOptional()
  @IsBoolean()
  isSystemRole?: boolean;

  // Required when isSystemRole is false/omitted (a department role must
  // have one, per core.roles' own trg_validate_role_department_required
  // trigger); must be absent/undefined for a system role. Both rules are
  // enforced in RoleService.create(), since they depend on isSystemRole.
  @IsOptional()
  @IsUuidLike()
  departmentId?: string;
}
