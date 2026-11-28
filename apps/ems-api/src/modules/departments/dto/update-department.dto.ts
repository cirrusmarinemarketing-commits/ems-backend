
import {
  IsBoolean,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

export class UpdateDepartmentDto {
  @IsOptional()
  @IsUuidLike()
  companyId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateDepartmentStatusDto {
  @IsBoolean()
  isActive: boolean;
}
