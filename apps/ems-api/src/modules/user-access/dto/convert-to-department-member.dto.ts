import { ArrayUnique, IsArray, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

// Rule 6: system account -> department member. See
// UserAccessService.convertToDepartmentMember.
export class ConvertToDepartmentMemberDto {
  @IsUuidLike()
  departmentId: string;

  @IsArray()
  @ArrayUnique()
  @IsUuidLike({ each: true })
  roleIds: string[];

  // [Company/department/role rules, claude_prompt.txt] Part 3: "the note
  // field consistently with transfers."
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string | null;
}
