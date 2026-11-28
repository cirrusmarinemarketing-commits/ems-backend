import { ArrayUnique, IsArray } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// Full-replace set for a role's permissions -- see RoleService.replacePermissions
// for the diff-and-apply transaction that turns this into the actual
// core.role_permissions rows (no zero-permission window mid-update).
export class ReplaceRolePermissionsDto {
  @IsArray()
  @ArrayUnique()
  @IsUuidLike({ each: true })
  permissionIds: string[];
}
