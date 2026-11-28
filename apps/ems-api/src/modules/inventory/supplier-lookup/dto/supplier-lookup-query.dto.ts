import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

// claude_prompt.txt ("Round 10: Lots and suppliers"), Task 3: "a
// read-only, searchable, paginated route returning active suppliers
// (id, name, abbreviation) from procurement.suppliers."
export class SupplierLookupQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}
