import { IsBoolean, IsDateString, IsOptional, IsString } from 'class-validator';

// Revoke a token by setting isActive=false -- there is no separate
// "revoke" action endpoint since it's a single plain field flip.
export class UpdateClientAccessTokenDto {
  @IsOptional()
  @IsString()
  label?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
