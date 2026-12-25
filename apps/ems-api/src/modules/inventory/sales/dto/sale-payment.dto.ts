import { IsDateString, IsIn, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString } from 'class-validator';

export const SALE_PAYMENT_METHODS = ['cash', 'transfer', 'credit', 'credit_card'] as const;
export type SalePaymentMethod = (typeof SALE_PAYMENT_METHODS)[number];

export class RecordSalePaymentDto {
  // Amount taken off the sale's net total (before the 3% card fee).
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount!: number;

  @IsIn(SALE_PAYMENT_METHODS)
  paymentMethod!: SalePaymentMethod;

  @IsOptional()
  @IsDateString()
  paidAt?: string;

  @IsOptional()
  @IsString()
  reference?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class ReverseSalePaymentDto {
  @IsString()
  @IsNotEmpty()
  remark!: string;
}
