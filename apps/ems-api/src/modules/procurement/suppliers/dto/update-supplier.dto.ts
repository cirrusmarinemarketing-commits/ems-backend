import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsNumber, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';
import { SupplierStatus } from '../entities/supplier.entity';
import { SupplierBankAccountPayloadDto } from './supplier-bank-account-payload.dto';

export class UpdateSupplierDto {
  @IsOptional()
  @IsString()
  name?: string;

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

  @IsOptional()
  @IsString()
  abbreviation?: string;

  // claude_prompt.txt ("Implement Supplier Create and Update APIs"): when
  // provided, the submitted array is the COMPLETE desired set of bank
  // accounts -- existing rows not represented in it (by `id`) are deleted,
  // items with an `id` are updated in place, items without one are
  // inserted. When this field is omitted entirely from the request body,
  // the supplier's existing bank accounts are left completely unchanged.
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SupplierBankAccountPayloadDto)
  bankAccounts?: SupplierBankAccountPayloadDto[];

  // Same "complete desired collection when provided, untouched when
  // omitted" semantics as bankAccounts above, but simpler: brand links
  // carry no data of their own beyond the pair itself, so there is no
  // "edit" case -- only add (brandId present now, wasn't before) and
  // remove (was present, now isn't). Every id is validated against
  // inventory.brands before any change is applied (service layer).
  @IsOptional()
  @IsArray()
  @IsUuidLike({ each: true })
  brandIds?: string[];
}
