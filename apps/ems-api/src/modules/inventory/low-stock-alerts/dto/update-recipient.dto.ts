import { IsBoolean, IsEmail, IsOptional } from 'class-validator';

export class UpdateLowStockAlertRecipientDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
