import { IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export class CreateQuoteRequestLineDto {
  @IsUuidLike()
  quoteRequestId: string;

  @IsOptional()
  @IsUuidLike()
  itemId?: string;

  @IsString()
  description: string;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsString()
  unit: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  targetPrice?: number;
}
