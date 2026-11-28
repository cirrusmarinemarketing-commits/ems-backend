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
exports.UpdateTechnicianReportDto = exports.TechnicianReportStatus = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../common/is-uuid-like");
const photo_dto_1 = require("./photo.dto");
const create_technician_report_dto_1 = require("./create-technician-report.dto");
var TechnicianReportStatus;
(function (TechnicianReportStatus) {
    TechnicianReportStatus["DRAFT"] = "draft";
    TechnicianReportStatus["SUBMITTED"] = "submitted";
    TechnicianReportStatus["APPROVED"] = "approved";
    TechnicianReportStatus["INVOICED"] = "invoiced";
})(TechnicianReportStatus || (exports.TechnicianReportStatus = TechnicianReportStatus = {}));
// No DB trigger enforces a status transition order for this table (unlike
// operations.job_parts) -- status is a plain direct write here, same as
// sales.invoices.status elsewhere in this app.
//
// reportNumber is deliberately absent -- always mirrors this row's own id,
// set once at creation, never independently editable (see
// CreateTechnicianReportDto). technicianName is also absent: whenever
// technicianId is included in an update, TechnicianReportService re-derives
// it from hr.team_members, the same as on create -- never trusted as
// free-text here either. hoursWorked/overtimeHours are absent too: whenever
// startTime/endTime/technicianId change, the service recomputes both from
// scratch rather than accepting a client-supplied value. [v17] `date` (the
// report DOCUMENT's creation timestamp -- distinct from startTime/endTime)
// is also absent: "creation datetime remains immutable unless there is an
// explicit existing correction workflow" -- none exists, so it's immutable
// via this API entirely, the same as reportNumber.
//
// [Labor rate] laborRate DOES stay here (unlike CreateTechnicianReportDto,
// which no longer accepts it at all) -- this endpoint is reachable only by
// a caller holding technician_reports.update (Admin/HR), so an admin
// correcting the standard default rate on a specific report is exactly the
// "we will make it configurable later" hook the brief asked for. A
// Technician can never reach this endpoint regardless of what's in the
// body (see TechnicianReportController.update).
class UpdateTechnicianReportDto {
}
exports.UpdateTechnicianReportDto = UpdateTechnicianReportDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "technicianId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "projectId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "workOrderId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "scheduledJobId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "workSessionId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "invoiceId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "externalInvoiceReference", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "workDescription", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(create_technician_report_dto_1.WorkType),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "workType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "location", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "startTime", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "endTime", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateTechnicianReportDto.prototype, "laborRate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => photo_dto_1.PhotoDto),
    __metadata("design:type", Array)
], UpdateTechnicianReportDto.prototype, "photos", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "customerName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(TechnicianReportStatus),
    __metadata("design:type", String)
], UpdateTechnicianReportDto.prototype, "status", void 0);
