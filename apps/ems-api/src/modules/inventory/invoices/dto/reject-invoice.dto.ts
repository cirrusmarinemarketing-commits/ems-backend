import { IsNotEmpty, IsString } from 'class-validator';

// claude_prompt.txt, section 2: "Reject (body must contain the remark;
// writes the reject log row in the same transaction as the status
// change)." 1(f): the remark is required and non-empty -- enforced here
// (IsNotEmpty, which also rejects a whitespace-only string once trimmed
// by class-validator's own default behavior is NOT assumed; the service
// also relies on the database's own CHECK (btrim(remark) <> '') as the
// authoritative guard).
export class RejectInvoiceDto {
  @IsString()
  @IsNotEmpty()
  remark: string;
}
