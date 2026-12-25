import { IsOptional, IsString } from 'class-validator';

// Values are checked in the service so the error body carries an errorCode (same approach as UpdateQuotationStatusDto)
export class UpdatePaymentStatusDto {
  @IsString()
  paymentStatus: string;
}

export class UpdateWorkStatusDto {
  @IsString()
  workStatus: string;

  @IsOptional()
  @IsString()
  reason?: string;
}
