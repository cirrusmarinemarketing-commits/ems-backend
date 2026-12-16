import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsIn, IsOptional, IsString, Matches, ValidateNested } from 'class-validator';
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
// workOrderId/scheduledJobId are optional individually because office
// reports use neither; exactly one selects the field-job path. Both field
// target types use the same ownership/checkout/job-status validation, and
// workSessionId must link to the selected target. If no session is given,
// the service resolves the latest eligible session for that technician
// and target. Office reports cannot supply a workSessionId.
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
// [Office reports as Daily Task Reports] No field job target means the
// office/Daily-Task-Report path. Exactly one of workOrderId or
// scheduledJobId selects the corresponding field path.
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

  // Scheduled Jobs use the completed Work Session report flow while
  // retaining their distinct target relationship.
  @IsOptional()
  @IsUuidLike()
  scheduledJobId?: string;

  @IsOptional()
  @IsUuidLike()
  workSessionId?: string;

  // [Office-employee report flow] Office-path only -- "start/end time
  // should auto-fill from that day's clock_attendance check-in/check-out,
  // editable." The Work-Order/technician path NEVER accepts these (v17:
  // enforced -- TechnicianReportService.create() rejects either field
  // outright for field-job reports, not just ignores them.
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

  // Required on a field-job path but optional here at the DTO level -- an office report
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

  // [Implement Office Daily Report enhancements, claude_prompt.txt]
  // Office-path only -- submit a report for today or any of the previous
  // 7 Bangkok calendar days, instead of always today. Omitted means
  // "today in Asia/Bangkok," same as before this field existed.
  // Deliberately a plain `YYYY-MM-DD` shape check here, not `@IsDateString()`
  // (the decorator this DTO's own startTime/endTime fields use for full
  // ISO datetimes, a different shape entirely) -- the actual future-date/
  // >7-days-back/invalid-calendar-date rules are enforced in
  // TechnicianReportService (where "today in Bangkok" is actually computed
  // and where a technician.workOrderId-style explanatory 400 message can be
  // raised), not duplicated here as a second source of truth.
  // TechnicianReportService.create()'s own field-job branch never reads
  // this field -- a field report's startTime/endTime always come from its
  // linked Work Session, unaffected by this addition.
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'workDate must be in YYYY-MM-DD format' })
  workDate?: string;
}
