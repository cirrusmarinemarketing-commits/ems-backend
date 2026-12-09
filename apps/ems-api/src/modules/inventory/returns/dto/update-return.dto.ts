import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsOptional, IsString, Matches, ValidateNested } from 'class-validator';
import { CreateReturnLineDto } from './create-return.dto';

// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2 Finalization &
// Integration"), Section 2: a pending Return's own creator may edit its
// lines (quantities, condition/remark, and which source Requisition Line
// each one points to) and its descriptive header fields. `lines`, when
// supplied, replaces every existing line of the Return as one atomic
// operation (ReturnsService.editReturn()'s delete-then-reinsert) -- not a
// partial per-line patch -- so the same @ArrayMinSize(1)/@ValidateNested
// shape CreateReturnDto.lines already uses applies here unchanged.
// `lines` itself is optional on this DTO only so a caller can edit solely
// the descriptive fields (e.g. note) without having to resend every line.
export class UpdateReturnDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateReturnLineDto)
  lines?: CreateReturnLineDto[];

  @IsOptional()
  @IsString()
  evidenceImagePath?: string;

  @IsOptional()
  @IsString()
  returnerName?: string;

  @IsOptional()
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'actualReturnDate must be in YYYY-MM-DD format' })
  actualReturnDate?: string;

  @IsOptional()
  @IsString()
  note?: string;
}
