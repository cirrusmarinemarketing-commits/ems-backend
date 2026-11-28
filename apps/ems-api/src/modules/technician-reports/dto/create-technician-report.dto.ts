import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsIn, IsOptional, IsString, ValidateNested } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';
import { PhotoDto } from './photo.dto';

export enum WorkType {
  REPAIR = 'repair',
  MAINTENANCE = 'maintenance',
  INSTALLATION = 'installation',
  INSPECTION = 'inspection',
  SERVICE = 'service',
  OTHER = 'other',
}

// [Technician Report automatic fields, v16/v17] reportNumber/date/
// technicianName/startTime/endTime/hoursWorked/overtimeHours/createdBy are
// ALL deliberately ABSENT here -- every one of them is data the system
// already knows/can derive/must control, not something a caller should
// supply:
//   - reportNumber: TechnicianReportService.create() sets it equal to the
//     new row's own generated id (a UUID string). Never client-supplied.
//   - date: set to now() at creation time ("the report should default to
//     the exact date and time when the report is created") -- this is the
//     DOCUMENT creation timestamp, distinct from startTime/endTime below.
//   - technicianName/createdBy: always derived server-side, never client
//     input. technicianId itself is BACK on this DTO as of v98 (see its
//     own field comment below) -- but only ever taken from the request
//     body when the caller holds technician_reports.update; for anyone
//     else the controller still ignores it and derives the caller's own
//     id, exactly as v17 closed the v16 impersonation gap. The DTO field
//     existing again does not reopen that gap -- the controller's ownership
//     check runs before the service ever sees this value.
//   - startTime/endTime: [v17] "must NOT be able to create a report while
//     its Work Session is still open... start_time/end_time should come
//     from the completed Work Session." Always resolved server-side from
//     the linked hr.work_sessions row (see TechnicianReportService); a
//     technician never gets to type these directly anymore.
//   - hoursWorked/overtimeHours: computed from the resolved session's
//     start/end (and, for overtime, the technician's working schedule --
//     the same schedule-vs-actual-end rule ClockAttendanceService already
//     uses for Employee Attendance, not a second invented rule).
//
// [v17] workOrderId used to be REQUIRED -- "the required sequence is
// Assigned Work Order -> completed Job Work Session -> Create Technician
// Report," and there is no check-out workflow to validate without a Work
// Order to anchor it to. [Office-employee report flow] Widened back to
// optional: that sequence is still exactly how the WORK-ORDER path works,
// unchanged -- but it's no longer the only path this DTO accepts (see the
// class-level comment below). scheduledJobId is still gone entirely (the
// Scheduled Job decision from v16 still applies -- no Scheduled Job
// branch in this workflow, technician OR office). workSessionId stays
// optional and Work-Order-path-only: give it explicitly (the
// checkout-nudge preset) or omit it and let the service resolve "the
// latest completed session for this technician+Work Order" itself -- see
// TechnicianReportService.resolveSessionForReport(). Never set on an
// office-path report (there is no session to link).
//
// [Technician report simplification] findings/recommendations/
// customerSignature/notes are gone from this DTO entirely -- confirmed no
// other code path (invoicing rollup, export, etc.) reads any of the four
// off a technician_reports row, so removing them here and from the
// frontend form/detail view is safe. Their DB columns are deliberately
// LEFT IN PLACE (operations.technician_reports keeps findings/
// recommendations/customer_signature/notes as real columns) -- only the
// app-layer read/write/display stops; nothing was migrated away.
// customerName is a separate field and stays (not part of this removal).
//
// totalPartsCost/totalCustomerPartsPrice (trigger-maintained from
// operations.job_parts) and laborCost/totalCost (GENERATED from
// hours_worked * labor_rate) are deliberately absent -- attach parts via
// the Job Parts endpoints (workOrderId or technicianReportId), not an
// embedded array like the old system's `partsUsed` -- that embedding is
// exactly what the job_parts table normalizes away (DATABASE_V2.md).
//
// [Save & Submit merge] `status` is now accepted, but restricted to
// 'draft' (the DB column default -- omit the field entirely for the same
// effect) or 'submitted' -- never 'approved'/'invoiced', which stay
// reachable only via the Admin/HR update path. Safe to accept here at
// all only because create() always resolves technicianId from the
// authenticated caller (never the body, never client-selectable) --
// this lets a technician submit their own live-written report in the
// same request that creates it, mirroring the self-service update route
// (TechnicianReportController rule (b)), which already lets the same
// caller PATCH their own draft straight to 'submitted'.
//
// [Labor rate] laborRate is ALSO absent here -- "Technician MUST NOT be
// able to change the Labor rate/value... do not allow the technician to
// submit a custom Labor value." TechnicianReportService.create() always
// stamps the standard default rate (DEFAULT_LABOR_RATE) itself; there is
// no way to influence it from this endpoint at all. Because the global
// ValidationPipe runs with whitelist+forbidNonWhitelisted, a caller who
// still sends `laborRate` in the body gets a 400, not a silent ignore --
// enforced by the backend, not just by the frontend hiding the field.
// Correcting a report's rate afterwards remains an Admin/HR-only path via
// UpdateTechnicianReportDto (gated by technician_reports.update), which is
// the "we will make it configurable later" hook for now.
// [Office reports as Daily Task Reports] `workOrderId` present means the
// field/Work-Order path (unchanged); absent means the office/Daily-Task-
// Report path -- that's now the ONLY discriminator create() needs.
// `projectId` USED TO live on this DTO (the office path's REQUIRED
// target, `v94`-`v100`) -- removed entirely here, not just made optional:
// an office report no longer targets a Project at all (it's a
// free-standing daily activity summary, not field work with the Project
// swapped out for something lighter). class-validator's global
// `forbidNonWhitelisted` ValidationPipe now rejects a `projectId` sent on
// create with a 400, rather than silently accepting and ignoring it.
// `UpdateTechnicianReportDto` is a genuinely separate class (confirmed by
// reading it, not assumed) with its own independent `projectId?` field --
// this removal doesn't touch it; an Admin/HR correction to an existing
// (pre-this-task) office report's projectId is still possible via that
// endpoint, unaffected. No `taskId` field: `operations.
// technician_reports` has no `task_id` column (confirmed live -- only
// project_id/work_order_id/scheduled_job_id exist).
export class CreateTechnicianReportDto {
  // [Ownership guard, v98] Absent means "create for myself" -- the
  // controller always resolves this to the caller's own team_members.id
  // in that case, exactly as before this field existed. Present-and-
  // different-from-the-caller's-own-id is ONLY accepted from a caller who
  // holds technician_reports.update (Owner/Admin/Manager) -- anyone else
  // gets a 403, checked in the controller before this DTO's values reach
  // the service at all. This mirrors UpdateTechnicianReportDto's own
  // technicianId field (Admin/HR reassigning an existing report) -- CREATE
  // previously had no such field, so an elevated caller could not create a
  // report "for" someone else at all; this closes that gap explicitly
  // rather than leaving it implicit.
  @IsOptional()
  @IsUuidLike()
  technicianId?: string;

  @IsOptional()
  @IsUuidLike()
  workOrderId?: string;

  @IsOptional()
  @IsUuidLike()
  workSessionId?: string;

  // [Office-employee report flow] Office-path only -- "start/end time
  // should auto-fill from that day's clock_attendance check-in/check-out,
  // editable." The Work-Order/technician path NEVER accepts these (v17:
  // "a technician never gets to type these directly anymore," still
  // enforced -- TechnicianReportService.create() rejects either field
  // outright whenever workOrderId is given, not just ignores them).
  @IsOptional()
  @IsString()
  startTime?: string;

  @IsOptional()
  @IsString()
  endTime?: string;

  @IsOptional()
  @IsUuidLike()
  invoiceId?: string;

  @IsOptional()
  @IsString()
  externalInvoiceReference?: string;

  @IsString()
  workDescription: string;

  // [Office reports as Daily Task Reports] Required on the Work-Order path
  // (unchanged) but now optional here at the DTO level -- an office report
  // has no Work Type at all, and TechnicianReportService.createOfficeReport()
  // never reads this field even if a client sends one (silently ignored,
  // not rejected -- the frontend simply stops sending it for this path).
  @IsOptional()
  @IsEnum(WorkType)
  workType?: WorkType;

  // [Office reports as Daily Task Reports] Same as workType above --
  // office reports have no job-site Location concept; createOfficeReport()
  // never reads this field either, even if sent.
  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PhotoDto)
  photos?: PhotoDto[];

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsOptional()
  @IsIn(['draft', 'submitted'])
  status?: 'draft' | 'submitted';
}
