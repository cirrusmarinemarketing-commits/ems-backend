import { IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

export enum JobPartSource {
  PLANNED = 'planned',
  ADDITIONAL = 'additional',
}

// Status is deliberately NOT a field here -- the service derives the initial
// status from `source` (planned -> 'planned', additional -> 'requested'),
// matching the only two states the DB's insert-boundary trigger allows a new
// row to start in (operations.enforce_job_part_insert_status). No point
// duplicating that decision in two places.
//
// partName/unit/unitCost/unitSellPrice are optional here: if itemId is given
// and any of them are omitted, the service snapshots them from the catalog
// item (INVENTORY_PARTS_PROPOSAL.md §6). If itemId is omitted (a one-off,
// non-catalog part), all four become required -- enforced in the service,
// since class-validator can't easily express "required unless itemId is set"
// without a custom validator, and the friendly error is worth writing by hand.
export class CreateJobPartDto {
  @IsOptional()
  @IsUuidLike()
  workOrderId?: string;

  @IsOptional()
  @IsUuidLike()
  technicianReportId?: string;

  // [Session-scoped job parts] Optional, explicit override for the
  // "creator has an active session on this Work Order right now"
  // auto-detection in JobPartService.create() -- used by the report page,
  // which already knows the exact session (from the report itself, or the
  // /technician-reports/new preset) even after that session has been
  // checked out and is no longer "active." Trusted the same way
  // workOrderId/technicianReportId already are here (validated by the
  // controller's existing assignment/permission checks, not re-verified
  // against "is this really your session") -- if omitted, the service
  // falls back to auto-detecting the caller's own active session instead.
  @IsOptional()
  @IsUuidLike()
  workSessionId?: string;

  @IsOptional()
  @IsUuidLike()
  itemId?: string;

  // [Stock Reservations] Optional at create time -- lets a caller pin down
  // where a planned part will come from before it's actually issued, which
  // is what lets JobPartService advance-reserve stock for it (see that
  // service's own comment). Most rows still leave this null and only get a
  // warehouse at Issue time, exactly as before -- this field doesn't change
  // that default, it just makes the value settable earlier when a caller
  // wants to.
  @IsOptional()
  @IsUuidLike()
  warehouseId?: string;

  @IsOptional()
  @IsString()
  partName?: string;

  @IsOptional()
  @IsString()
  partNo?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsEnum(JobPartSource)
  source: JobPartSource;

  // Only meaningful when source='planned' -- the DB rejects it otherwise
  // (chk_job_parts_planned_source). Left for the DB to enforce rather than
  // duplicated here.
  @IsOptional()
  @IsNumber()
  @Min(0)
  quantityPlanned?: number;

  @IsNumber()
  @Min(0)
  quantityRequested: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unitCost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  unitSellPrice?: number;

  @IsOptional()
  @IsUuidLike()
  requestedBy?: string;

  @IsUuidLike()
  createdBy: string;
}
