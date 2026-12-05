import { IsDateString, IsOptional } from 'class-validator';

// claude_prompt.txt ("v232 -- Inventory Requisition Expected Return
// Date"): the requisition workflow had no generic update endpoint before
// this round -- only create, approve, and reject. This DTO is
// deliberately scoped to the one field this task asks to make
// updatable; it is not a general-purpose requisition-editing DTO, and
// no other field (lines, evidenceImagePath, status, etc.) is included
// here, per this task's own "do not modify unrelated Inventory features
// or workflows" / "do not expand the task beyond this scope."
export class UpdateRequisitionDto {
  @IsOptional()
  @IsDateString()
  expectedReturnDate?: string;
}
