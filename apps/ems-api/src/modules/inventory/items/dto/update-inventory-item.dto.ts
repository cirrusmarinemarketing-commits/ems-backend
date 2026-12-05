import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Matches, Min } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';
import { ReturnPolicy } from '../entities/inventory-item.entity';

// Same field set as create, all optional, minus createdBy -- matches the
// existing pattern this file already used (PartialType-equivalent,
// explicit). updatedBy is new: inventory.items_log_price_change()
// (1788536000000-InventoryRedesignLotsAndReceiving) requires NEW.updated_by
// to be set whenever unit_price changes, so it must be settable on every
// update, not only price-changing ones (a caller sends it whenever it
// knows who is making the edit, same client-supplied, not session-derived
// pattern createdBy already uses).
export class UpdateInventoryItemDto {
  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Matches(/^[A-Za-z0-9]+$/, {
    message: 'partCode must contain only letters and numbers (no dashes, spaces, or special characters)',
  })
  partCode?: string;

  @IsOptional()
  @IsUuidLike()
  brandId?: string;

  @IsOptional()
  @IsUuidLike()
  categoryId?: string;

  @IsOptional()
  @IsUuidLike()
  unitId?: string;

  @IsOptional()
  @IsUuidLike()
  companyId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @IsOptional()
  @IsEnum(ReturnPolicy)
  returnPolicy?: ReturnPolicy;

  @IsOptional()
  @IsString()
  imagePath?: string;

  // claude_prompt.txt ("v231 -- Inventory Item Activation and Reorder
  // Point Implementation"): isActive=false is how an item is
  // deactivated, isActive=true reactivates it -- always through this
  // same PATCH, same inventory.update permission, never a physical
  // delete (that stays remove()'s own, separate, unrelated hard-delete
  // path).
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  reorderPoint?: number;

  @IsOptional()
  @IsUuidLike()
  updatedBy?: string;
}
