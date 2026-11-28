import { IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export class UpdateRecurringTemplateLineDto {
  @IsOptional()
  @IsUuidLike()
  itemId?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  quantity?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @IsOptional()
  @IsInt()
  sortOrder?: number;
}
