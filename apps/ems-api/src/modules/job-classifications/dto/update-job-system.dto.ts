import { IsInt, IsOptional, IsString, Min } from 'class-validator';

// Same reasoning as create-job-system.dto.ts: isActive is not settable
// through this PATCH -- only through the dedicated activate/deactivate
// endpoints (Section 2's own separate required operation).
export class UpdateJobSystemDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  code?: number;

  @IsOptional()
  @IsString()
  name?: string;
}
