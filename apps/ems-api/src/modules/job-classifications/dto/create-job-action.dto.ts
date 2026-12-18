import { IsInt, IsString, Min } from 'class-validator';

// Mirrors create-job-system.dto.ts exactly -- same uniqueness/isActive
// reasoning, applied to operations.job_actions instead.
export class CreateJobActionDto {
  @IsInt()
  @Min(0)
  code: number;

  @IsString()
  name: string;
}
