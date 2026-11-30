import { ArrayUnique, IsArray, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

// Rule 6: department member -> system account. See
// UserAccessService.convertToSystemAccount.
export class ConvertToSystemAccountDto {
  @IsArray()
  @ArrayUnique()
  @IsUuidLike({ each: true })
  roleIds: string[];

  // [Company/department/role rules, claude_prompt.txt] Part 3: "the note
  // field consistently with transfers" -- same optional shape as
  // TransferUserDepartmentDto.note.
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string | null;
}
