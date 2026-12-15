import { Transform } from 'class-transformer';
import { IsArray, IsEmail, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

// Clients page (ems-frontend): a blank text input submits '' , not undefined
// -- normalize to null so it's stored as a real SQL NULL (what every column
// here already defaults to / allows) rather than an empty string, and so a
// PATCH that clears a field actually clears it (TypeORM's Repository.update()
// ignores an `undefined` property entirely, but DOES include an explicit
// `null` in the SET clause -- undefined would silently leave the old value).
// IsOptional() already treats null the same as undefined (skips validation),
// so this doesn't weaken validation for a value that's actually provided.
const emptyToNull = ({ value }: { value: unknown }) => (value === '' ? null : value);

export enum ClientStatus {
  LEAD = 'lead',
  PROSPECT = 'prospect',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  CHURNED = 'churned',
}

export enum PipelineStage {
  NEW = 'new',
  CONTACTED = 'contacted',
  QUALIFIED = 'qualified',
  PROPOSAL = 'proposal',
  NEGOTIATION = 'negotiation',
  WON = 'won',
  LOST = 'lost',
}

// last_contact_date/next_follow_up_date are deliberately NOT here -- they are
// trigger-maintained from crm.interactions (crm.recompute_client_contact_dates)
// and must never be set directly (DATABASE_V3.md §10, §29).
export class CreateClientDto {
  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 4.1: "name must be required and non-empty." `@IsString()`
  // alone (the pre-existing decorator) already rejects a missing/non-
  // string `name` -- the confirmed gap was specifically an EMPTY string
  // (`''` passes `@IsString()`, since it IS a string). `@IsNotEmpty()`
  // closes that; deliberately NOT given the `emptyToNull` transform every
  // optional field below has, since `name` is required -- turning `''`
  // into `null` would make it valid-but-missing instead of rejected.
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  companyName?: string;

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 4.1: "email must be validated with @IsEmail() when
  // provided... optional email values should follow the project's
  // established optional-field conventions" -- `@IsOptional()` +
  // `emptyToNull` are both kept exactly as before (a blank input still
  // becomes `null`, not a validation error, matching every other optional
  // field on this DTO); only the previous plain `@IsString()` is replaced
  // with `@IsEmail()`, matching the established convention already used
  // elsewhere in this codebase (team-members/user-access DTOs' own
  // `@IsOptional() @IsEmail() email?: string;`).
  @IsOptional()
  @Transform(emptyToNull)
  @IsEmail()
  email?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  phone?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  address?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  city?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  country?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  website?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  industry?: string;

  @IsOptional()
  @IsEnum(ClientStatus)
  status?: ClientStatus;

  @IsOptional()
  @IsEnum(PipelineStage)
  pipelineStage?: PipelineStage;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsUuidLike()
  assignedTo?: string;

  @IsOptional()
  @IsNumber()
  dealValue?: number;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  source?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  notes?: string;
}
