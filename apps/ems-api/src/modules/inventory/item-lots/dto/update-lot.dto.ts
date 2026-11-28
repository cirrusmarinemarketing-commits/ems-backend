import { IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// claude_prompt.txt ("Round 10: Lots and suppliers"): "a new route that
// accepts only supplier_id and note, records the editor and the time,
// and rejects any other field." Only these two fields exist on this
// DTO -- the app's global ValidationPipe (main.ts: whitelist: true,
// forbidNonWhitelisted: true) rejects anything else in the request body.
export class UpdateLotDto {
  @IsOptional()
  @IsUuidLike()
  supplierId?: string | null;

  @IsOptional()
  @IsString()
  note?: string | null;
}
