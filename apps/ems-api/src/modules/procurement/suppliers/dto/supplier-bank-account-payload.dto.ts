import { IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// claude_prompt.txt ("Implement Supplier Create and Update APIs"): shared by
// both CreateSupplierDto and UpdateSupplierDto's `bankAccounts` arrays.
// `id` is optional -- present on an update call to edit an existing row
// (absent `id`s already on the supplier are deleted; present `id`s are
// updated in place), always absent on create. `bankAccountName`/
// `bankAccountNumber` are required on every submitted item regardless of
// whether `id` is present -- "treat the submitted collection as the
// complete desired collection" (the task's own wording) means each item is
// a full record, not a partial patch of an existing one.
export class SupplierBankAccountPayloadDto {
  @IsOptional()
  @IsUuidLike()
  id?: string;

  @IsOptional()
  @IsString()
  bankName?: string;

  @IsString()
  bankAccountName: string;

  @IsString()
  bankAccountNumber: string;
}
