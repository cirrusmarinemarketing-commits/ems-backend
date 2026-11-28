import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// Pure lift-and-shift from inventory_sys's own CreateItemCategoryDto
// (merge step 6). IsUuidLike, not IsUUID, per this repo's own convention.
//
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 3: description removed (column dropped in Round 1);
// abbreviation added; code is now required (NOT NULL at the DB level).
export class CreateItemCategoryDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsUuidLike()
  parentId?: string;

  @IsString()
  @IsNotEmpty()
  abbreviation!: string;

  // Unique at the DB level (uq_item_categories_code) -- feeds
  // inventory.items_set_stock_code() directly.
  @IsString()
  @IsNotEmpty()
  code!: string;
}
