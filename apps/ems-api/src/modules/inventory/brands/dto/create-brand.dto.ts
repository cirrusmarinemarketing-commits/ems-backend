import { IsNotEmpty, IsString } from 'class-validator';

// Pure lift-and-shift from inventory_sys's own CreateBrandDto (merge
// step 6). createdBy is intentionally NOT a field here -- resolved
// server-side from the authenticated session (see BrandController),
// matching inventory_sys's own convention exactly.
export class CreateBrandDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  // Required -- uq_brands_abbreviation (unique at the DB level), and the
  // sole input inventory.items_set_barcode() reads for the brand half of
  // the formula. A collision comes back as a clean 4xx via rethrowDbError.
  @IsString()
  @IsNotEmpty()
  abbreviation!: string;
}
