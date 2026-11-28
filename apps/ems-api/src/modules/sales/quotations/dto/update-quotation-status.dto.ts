import { IsString } from 'class-validator';

// Deliberately just `@IsString()`, not `@IsEnum()` -- the enum check itself
// is done manually in the service so the error body can be the reference's
// own exact text (`{"error":"Invalid quotation status"}`), not
// class-validator's generated message.
export class UpdateQuotationStatusDto {
  @IsString()
  status: string;
}
