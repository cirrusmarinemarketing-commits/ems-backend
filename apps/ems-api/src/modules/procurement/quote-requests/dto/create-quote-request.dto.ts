import { IsDateString, IsEnum, IsOptional, IsString, Length } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export enum RfqStatus {
  DRAFT = 'draft',
  SENT = 'sent',
  RECEIVING = 'receiving',
  CLOSED = 'closed',
  AWARDED = 'awarded',
  CANCELLED = 'cancelled',
}

export class CreateQuoteRequestDto {
  @IsString()
  requestNumber: string;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsDateString()
  deadline: string;

  @IsOptional()
  @IsEnum(RfqStatus)
  status?: RfqStatus;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @IsOptional()
  @IsUuidLike()
  projectId?: string;

  @IsOptional()
  @IsUuidLike()
  awardedSupplierId?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsUuidLike()
  createdBy: string;
}
