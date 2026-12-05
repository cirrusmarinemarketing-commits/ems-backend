import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Matches, Min } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';
import { ReturnPolicy } from '../entities/inventory-item.entity';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 3: fields match the Round 1 "part" master shape.
// stockCode is never accepted here -- it is computed server-side by
// inventory.items_set_stock_code(). unitId stays required, matching the
// DB's own restored NOT NULL constraint (Round 2 Step 0); Unit itself is
// still an open decision, not decided here.
//
// partCode: claude_prompt.txt (Round 1) -- "must not contain -, spaces or
// special characters... Lowercase is converted to uppercase
// automatically, and the backend validates again." The character-set
// check happens here (accepts either case, since the database trigger
// does the actual uppercase normalization); the DB's own
// chk_items_part_code_format CHECK is the final, authoritative
// upper-case-only enforcement.
export class CreateInventoryItemDto {
  @IsString()
  description: string;

  @Matches(/^[A-Za-z0-9]+$/, {
    message: 'partCode must contain only letters and numbers (no dashes, spaces, or special characters)',
  })
  partCode: string;

  @IsUuidLike()
  brandId: string;

  @IsUuidLike()
  categoryId: string;

  @IsUuidLike()
  unitId: string;

  @IsUuidLike()
  companyId: string;

  @IsNumber()
  @Min(0)
  unitPrice: number;

  @IsEnum(ReturnPolicy)
  returnPolicy: ReturnPolicy;

  @IsOptional()
  @IsString()
  imagePath?: string;

  // claude_prompt.txt ("v231 -- Inventory Item Activation and Reorder
  // Point Implementation"): both optional on create, defaulting to
  // true/5 when omitted (the service, not the DTO, applies the default --
  // see items.service.ts's own create()) -- preserving every existing
  // caller that never sends these two fields. Same @IsNumber() convention
  // as unitPrice above, not @Type(() => Number): a JSON body's numeric
  // literal already deserializes as a JS number, and this DTO's sibling
  // numeric field has never needed a transform either.
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  reorderPoint?: number;

  @IsUuidLike()
  createdBy: string;
}
