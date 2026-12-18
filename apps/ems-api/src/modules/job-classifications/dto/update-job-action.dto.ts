import { IsInt, IsOptional, IsString, Min } from 'class-validator';

// Mirrors update-job-system.dto.ts exactly.
export class UpdateJobActionDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  code?: number;

  @IsOptional()
  @IsString()
  name?: string;
}
