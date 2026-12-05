import { IsBoolean, IsEmail, IsOptional } from 'class-validator';

export class CreateLowStockAlertRecipientDto {
  @IsEmail()
  email: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
