import { IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export class CreateRecurringTemplateLineDto {
  @IsUuidLike()
  templateId: string;

  @IsOptional()
  @IsUuidLike()
  itemId?: string;

  @IsString()
  description: string;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsNumber()
  @Min(0)
  unitPrice: number;

  @IsOptional()
  @IsInt()
  sortOrder?: number;
}
