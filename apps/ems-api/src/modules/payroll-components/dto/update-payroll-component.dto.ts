import { IsBoolean, IsOptional, IsString } from 'class-validator';

// componentType/code are immutable after creation -- payroll_line_items
// snapshot component_code/name at write time, but changing the catalog
// classification of an existing code after it may already be referenced is
// a modeling change, not an edit; create a new component instead.
export class UpdatePayrollComponentDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsBoolean()
  isStatutory?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  description?: string;
}
