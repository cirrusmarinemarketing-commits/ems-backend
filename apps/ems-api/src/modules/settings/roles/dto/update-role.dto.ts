import { IsOptional, IsString, MaxLength } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export class UpdateRoleDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  // [HR module creation flows, claude_prompt.txt] "add the department to
  // the create/update role DTOs". Only reachable for a non-system role --
  // RoleService.update() already rejects any edit to a system role
  // outright, unchanged. Validated (exists, active) in the service.
  @IsOptional()
  @IsUuidLike()
  departmentId?: string;
}
