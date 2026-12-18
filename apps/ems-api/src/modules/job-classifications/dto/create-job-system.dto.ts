import { IsInt, IsString, Min } from 'class-validator';

// claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
// Order Integration"), Section 2: code and name are both UNIQUE on
// operations.job_systems (1796207000000-WorkOrderJobClassification) --
// uniqueness is enforced at the DB level and surfaced as a clean 409 by
// rethrowDbError, same convention as work-types.service.ts/units.service.ts.
// isActive is deliberately NOT accepted here -- a new record is always
// created active (the column's own DB default); toggling it afterwards is
// Section 2's separate "Activate / Deactivate" operation, not part of Create.
export class CreateJobSystemDto {
  @IsInt()
  @Min(0)
  code: number;

  @IsString()
  name: string;
}
