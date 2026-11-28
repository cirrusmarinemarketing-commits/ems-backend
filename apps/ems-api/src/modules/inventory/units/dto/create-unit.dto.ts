import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

// Pure lift-and-shift from inventory_sys's own CreateUnitDto (merge step 6).
export class CreateUnitDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  abbreviation?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
