import {
  IsBoolean,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

export class CreateDepartmentDto {
  // [Companies -> core migration, claude_prompt.txt] Required -- every
  // department now belongs to a company.
  @IsUuidLike()
  companyId: string;

  @IsString()
  @MinLength(1)
  code: string;

  @IsString()
  @MinLength(1)
  name: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
