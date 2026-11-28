"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CreateTechnicianReportDto = exports.WorkType = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../common/is-uuid-like");
const photo_dto_1 = require("./photo.dto");
var WorkType;
(function (WorkType) {
    WorkType["REPAIR"] = "repair";
    WorkType["MAINTENANCE"] = "maintenance";
    WorkType["INSTALLATION"] = "installation";
    WorkType["INSPECTION"] = "inspection";
    WorkType["SERVICE"] = "service";
    WorkType["OTHER"] = "other";
})(WorkType || (exports.WorkType = WorkType = {}));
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
class CreateTechnicianReportDto {
}
exports.CreateTechnicianReportDto = CreateTechnicianReportDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateTechnicianReportDto.prototype, "technicianId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateTechnicianReportDto.prototype, "workOrderId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateTechnicianReportDto.prototype, "workSessionId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateTechnicianReportDto.prototype, "startTime", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateTechnicianReportDto.prototype, "endTime", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateTechnicianReportDto.prototype, "invoiceId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateTechnicianReportDto.prototype, "externalInvoiceReference", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateTechnicianReportDto.prototype, "workDescription", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(WorkType),
    __metadata("design:type", String)
], CreateTechnicianReportDto.prototype, "workType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateTechnicianReportDto.prototype, "location", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => photo_dto_1.PhotoDto),
    __metadata("design:type", Array)
], CreateTechnicianReportDto.prototype, "photos", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateTechnicianReportDto.prototype, "customerName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['draft', 'submitted']),
    __metadata("design:type", String)
], CreateTechnicianReportDto.prototype, "status", void 0);
