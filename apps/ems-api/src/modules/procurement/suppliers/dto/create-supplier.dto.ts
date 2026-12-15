import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsNumber, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';
import { SupplierStatus } from '../entities/supplier.entity';
import { SupplierBankAccountPayloadDto } from './supplier-bank-account-payload.dto';

export class CreateSupplierDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  contactName?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  website?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsEnum(SupplierStatus)
  status?: SupplierStatus;

  @IsOptional()
  @IsString()
  taxId?: string;

  @IsOptional()
  @IsString()
  paymentTerms?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  rating?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  // [Merge step 1] Kept optional, diverging deliberately from
  // inventory_sys's own `@IsNotEmpty() abbreviation!: string` -- see
  // supplier.entity.ts's own comment: the "required for barcode purposes"
  // justification in inventory_sys's entity comment doesn't hold up live
  // (the barcode trigger reads inventory.brands.abbreviation, not this
  // field). [Merge step 6 -- batch 2, the revisit this comment predicted]
  // Confirmed live again, unchanged conclusion: kept optional.
  // inventory_sys/frontend's own AddSupplier.tsx/AddSupplierModal.tsx
  // always send a real abbreviation value regardless (it's a required UI
  // field there), so this stays compatible either way -- no reason to
  // carry inventory_sys's stale rationale into a shared DTO once this
  // route becomes its one real write path.
  @IsOptional()
  @IsString()
  abbreviation?: string;

  @IsUuidLike()
  createdBy: string;

  // claude_prompt.txt ("Implement Supplier Create and Update APIs"): both
  // optional -- a supplier may be created with no bank accounts/brands at
  // all (test 1). When provided, every item is inserted (no `id` is ever
  // honored here; create() never updates an existing row).
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SupplierBankAccountPayloadDto)
  bankAccounts?: SupplierBankAccountPayloadDto[];

  @IsOptional()
  @IsArray()
  @IsUuidLike({ each: true })
  brandIds?: string[];
}
