import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// claude_prompt.txt ("Align stock_invoices with the stock-system form...").
// Section 2 behavior rules: "A draft invoice must be creatable as soon as
// company, customer details, payment method and due date are known, before
// any line exists" -- no lines field here at all. customerName is a single
// string, split server-side (InvoicesService) into customer_first_name/
// customer_last_name. paymentMethod carries the form's own dropdown values
// ('cash' | 'transfer' | 'credit'); 'credit' maps to the DB enum value
// 'credit_card' in the service, per the task's own explicit instruction.
// creditDays is the credit TERM (days before due), separate from
// paymentMethod; due_at is computed server-side as createdAt + creditDays,
// never sent by the client. discountPercent is the single invoice-wide
// percent discount (percent only, per the form) -- mapped to discount_type
// = 'percent' / discount_value = discountPercent in the service; there is
// no discount_type field here because the form only ever uses 'percent'.
//
// client_id / vessel_id / vessel_name are existing columns on
// stock_invoices.invoices but are not among the fields this task's section
// 2 "Behavior rules" describes for these routes, so they are deliberately
// not exposed here and stay NULL for every invoice created through this
// route (reported as a scope decision, not an omission).
export class CreateInvoiceDto {
  @IsUuidLike()
  companyId: string;

  @IsString()
  @IsNotEmpty()
  customerName: string;

  @IsOptional()
  @IsString()
  customerPhone?: string;

  @IsOptional()
  @IsString()
  customerAddress?: string;

  @IsOptional()
  @IsString()
  customerTaxId?: string;

  @IsIn(['cash', 'transfer', 'credit'])
  paymentMethod: 'cash' | 'transfer' | 'credit';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  creditDays?: number;

  @IsOptional()
  @Type(() => Number)
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}
