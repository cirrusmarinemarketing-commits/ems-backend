import { IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, Length, Min } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';
import { QuotationLineType } from '../entities/quotation-line.entity';

export class UpdateQuotationLineDto {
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

  @IsOptional()
  @IsEnum(QuotationLineType)
  lineType?: QuotationLineType;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsString()
  partNo?: string;

  @IsOptional()
  @IsNumber()
  unitCost?: number;

  @IsOptional()
  @IsNumber()
  unitCostForeign?: number;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @IsOptional()
  @IsNumber()
  exchangeRate?: number;

  @IsOptional()
  @IsNumber()
  markupPercent?: number;

  @IsOptional()
  @IsUuidLike()
  externalGroupId?: string;

  @IsOptional()
  @IsUuidLike()
  externalPartId?: string;

  @IsOptional()
  @IsString()
  ctlKey?: string;

  @IsOptional()
  @IsString()
  lineNotes?: string;

  @IsOptional()
  @IsBoolean()
  priceIncludesVat?: boolean;
}
