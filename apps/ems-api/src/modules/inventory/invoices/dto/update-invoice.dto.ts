import { Type } from 'class-transformer';
import { IsArray, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// claude_prompt.txt ("Align stock_invoices with the stock-system form...").
// Update draft only: every header field here is optional -- omitted means
// "leave unchanged." companyId is deliberately NOT a field on this DTO:
// section 5 says the company selector is locked once the draft exists
// (only customer details/payment timing/payment method/discounts/notes
// "stay editable"), and invoice_no already bakes in the company letter, so
// the company can never change after the draft is created.
//
// lines, when present, replaces the full line set: each entry with an `id`
// updates that existing line, each entry without one inserts a new line,
// and any existing line not present in the array is removed (the existing
// trg_stock_invoice_lines_guard trigger already enforces "only while the
// invoice is draft" for every one of these operations -- not re-checked
// here). This exact array-replace shape is not specified by the task
// (which only describes the behavior -- "lines can be added, changed, and
// removed while draft" -- not a request body shape), so it is a judgment
// call, reported as such.
export class UpdateInvoiceLineDto {
  @IsOptional()
  @IsUuidLike()
  id?: string;

  @IsUuidLike()
  itemId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  quantity: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @Min(0)
  @Max(100)
  discountPercent?: number;
}

export class UpdateInvoiceDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  customerName?: string;

  @IsOptional()
  @IsString()
  customerPhone?: string;

  @IsOptional()
  @IsString()
  customerAddress?: string;

  @IsOptional()
  @IsString()
  customerTaxId?: string;

  @IsOptional()
  @IsIn(['cash', 'transfer', 'credit'])
  paymentMethod?: 'cash' | 'transfer' | 'credit';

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

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateInvoiceLineDto)
  lines?: UpdateInvoiceLineDto[];
}
