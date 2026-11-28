import { IsDateString, IsNumber, IsOptional, IsString, NotEquals } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// To reverse a payment: POST a new row with amount = -(original.amount) and
// reversesPaymentId set to the original's id. The DB enforces the rest:
// amount <> 0 (chk_sales_payments_amount_nonzero), reversesPaymentId <> id
// (chk_sales_payments_no_self_reverse), at most one reversal per original
// (idx_sales_payments_one_reversal_per_original), and the reversal must
// target a payment on the SAME invoice
// (sales.validate_payment_reversal) -- all surfaced as 400/409 via
// rethrowDbError, not re-validated here.
export class CreatePaymentDto {
  @IsUuidLike()
  invoiceId: string;

  @IsNumber()
  @NotEquals(0)
  amount: number;

  @IsDateString()
  paymentDate: string;

  @IsOptional()
  @IsString()
  method?: string;

  @IsOptional()
  @IsString()
  reference?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsUuidLike()
  reversesPaymentId?: string;

  @IsOptional()
  @IsUuidLike()
  journalEntryId?: string;

  @IsUuidLike()
  createdBy: string;
}
