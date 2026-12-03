import { IsDateString, IsNotEmpty, IsOptional, IsString, Length } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export class UpdateQuotationDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  customerName?: string;

  @IsOptional()
  @IsUuidLike()
  clientId?: string;

  @IsOptional()
  @IsUuidLike()
  projectId?: string;

  @IsOptional()
  @IsUuidLike()
  vesselId?: string;

  @IsOptional()
  @IsDateString()
  issueDate?: string;

  @IsOptional()
  @IsDateString()
  validUntil?: string;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  terms?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUuidLike()
  convertedToInvoiceId?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsUuidLike()
  companyId?: string;
}
