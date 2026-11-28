import { Transform } from 'class-transformer';
import { IsArray, IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';
import { ClientStatus, PipelineStage } from './create-client.dto';

// Same normalization as CreateClientDto -- see its own comment: a cleared
// form field submits '', which must become a real NULL in the PATCH's SET
// clause, not be silently dropped (undefined) or stored as ''.
const emptyToNull = ({ value }: { value: unknown }) => (value === '' ? null : value);

// Same field set as create, minus createdBy -- and still no
// last_contact_date/next_follow_up_date (see create-client.dto.ts).
export class UpdateClientDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  companyName?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  email?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  phone?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  address?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  city?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  country?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  website?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  industry?: string;

  @IsOptional()
  @IsEnum(ClientStatus)
  status?: ClientStatus;

  @IsOptional()
  @IsEnum(PipelineStage)
  pipelineStage?: PipelineStage;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsUuidLike()
  assignedTo?: string;

  @IsOptional()
  @IsNumber()
  dealValue?: number;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  source?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  notes?: string;
}
