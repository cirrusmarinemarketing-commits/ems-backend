import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';
import { ReturnLineCondition } from '../entities/return-line.entity';

const RETURN_LINE_CONDITIONS = Object.values(ReturnLineCondition);

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 1: returnedBy is resolved server-side from the
// authenticated caller (ReturnsController), never trusted from the
// request body -- not a field here. Same shape as
// CreateRequisitionDto/CreateRequisitionLineDto (Round 2).
export class CreateReturnLineDto {
  @IsUuidLike()
  requisitionLineId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  quantity: number;

  // claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2 Backend
  // Workflow Implementation"), Part 2.1: optional -- an omitted value
  // defaults to 'good' in the service, preserving the exact behavior
  // every existing caller that does not yet send this field already
  // gets (full credit, unconditionally, as before this feature). @IsIn
  // rejects any value outside the 3 supported ones, per this task's own
  // explicit "Reject unsupported condition values."
  @IsOptional()
  @IsIn(RETURN_LINE_CONDITIONS)
  condition?: ReturnLineCondition;

  // claude_prompt.txt (Part 2.1): "Validate that damaged return lines
  // cannot be submitted without a meaningful remark." @ValidateIf scopes
  // this requirement to exactly the damaged case -- a 'good' or 'lost'
  // line, or one omitting condition entirely (defaults to 'good'), is
  // never required to supply one. The database's own
  // return_lines_damaged_requires_remark CHECK constraint enforces the
  // same rule again, independently, as a defense-in-depth backstop.
  @ValidateIf((o: CreateReturnLineDto) => o.condition === ReturnLineCondition.DAMAGED)
  @IsString()
  @IsNotEmpty({ message: 'remark is required and must be meaningful when condition is damaged' })
  // Matches the database's own return_lines_damaged_requires_remark
  // CHECK exactly (length(btrim(remark)) > 0) -- @IsNotEmpty alone only
  // rejects the literal empty string "", not a whitespace-only one like
  // "   ", which would otherwise pass this DTO check and only be caught
  // later by the DB constraint (a less friendly 400).
  @Matches(/\S/, { message: 'remark must not be blank' })
  remark?: string;
}

export class CreateReturnDto {
  @IsOptional()
  @IsString()
  evidenceImagePath?: string;

  // claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
  // Implementation (Phase 1)"): optional, same pattern as
  // evidenceImagePath above -- returnerName is a plain descriptive
  // field, never a substitute for returnedBy, which the controller
  // continues to resolve exclusively from the authenticated JWT user.
  @IsOptional()
  @IsString()
  returnerName?: string;

  // claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
  // Implementation (Phase 1)"): "Validate and handle the API date
  // format YYYY-MM-DD consistently." @IsDateString() alone (this
  // project's own CreateRequisitionDto.expectedReturnDate convention)
  // was found, by direct test, to also accept a full ISO 8601
  // date-TIME string (e.g. "2026-12-05T23:59:59.999Z") with zero
  // validation error -- not strict enough for a column that is `date`,
  // not `timestamp`. @Matches enforces the bare YYYY-MM-DD shape this
  // task asks for and the frontend's own existing
  // `/^\d{4}-\d{2}-\d{2}$/` convention (ReturnStockModal.tsx) already
  // uses; @IsDateString() is kept alongside it so an impossible
  // calendar date (e.g. "2026-13-45") is still rejected, which a bare
  // regex alone would not catch.
  @IsOptional()
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'actualReturnDate must be in YYYY-MM-DD format' })
  actualReturnDate?: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateReturnLineDto)
  lines!: CreateReturnLineDto[];
}
