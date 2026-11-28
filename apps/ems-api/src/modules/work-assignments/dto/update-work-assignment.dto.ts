import { IsBoolean, IsOptional, IsString } from 'class-validator';

// Only the "soft" fields are editable after creation -- changing which work
// item an assignment points at should be a new assignment, not a mutation of
// an existing one (mirrors the reasoning already applied to job_parts).
export class UpdateWorkAssignmentDto {
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  @IsOptional()
  @IsString()
  assignmentRole?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
