import { ArrayUnique, IsArray } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

// Full-replace set for a user's role assignments -- see
// UserAccessService.replaceUserRoles for the diff-and-apply transaction.
export class ReplaceUserRolesDto {
  @IsArray()
  @ArrayUnique()
  @IsUuidLike({ each: true })
  roleIds: string[];
}
