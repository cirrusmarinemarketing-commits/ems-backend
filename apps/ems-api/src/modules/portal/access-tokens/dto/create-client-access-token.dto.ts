import { IsBoolean, IsDateString, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// view_count/last_viewed_at are deliberately absent -- see entity comment.
export class CreateClientAccessTokenDto {
  @IsOptional()
  @IsUuidLike()
  clientId?: string;

  @IsString()
  token: string;

  @IsOptional()
  @IsString()
  label?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @IsUuidLike()
  createdBy: string;
}
