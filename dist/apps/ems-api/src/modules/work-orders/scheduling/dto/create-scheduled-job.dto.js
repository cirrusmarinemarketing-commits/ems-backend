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
exports.CreateScheduledJobDto = exports.ScheduledJobStatus = exports.ScheduledJobPriority = void 0;
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../../common/is-uuid-like");
var ScheduledJobPriority;
(function (ScheduledJobPriority) {
    ScheduledJobPriority["LOW"] = "low";
    ScheduledJobPriority["MEDIUM"] = "medium";
    ScheduledJobPriority["HIGH"] = "high";
    ScheduledJobPriority["URGENT"] = "urgent";
})(ScheduledJobPriority || (exports.ScheduledJobPriority = ScheduledJobPriority = {}));
var ScheduledJobStatus;
(function (ScheduledJobStatus) {
    ScheduledJobStatus["SCHEDULED"] = "scheduled";
    ScheduledJobStatus["IN_PROGRESS"] = "in_progress";
    ScheduledJobStatus["COMPLETED"] = "completed";
    ScheduledJobStatus["CANCELLED"] = "cancelled";
    ScheduledJobStatus["ON_HOLD"] = "on_hold";
})(ScheduledJobStatus || (exports.ScheduledJobStatus = ScheduledJobStatus = {}));
// jobType is a plain text column in schema.sql, not a Postgres enum --
// unlike work_orders.type, it's freeform (matches operations.scheduled_jobs
// exactly, not invented). No Technician Assignment fields here -- that's
// operations.scheduled_job_assignees, a separate join table with zero API
// surface today (see BACKEND_GAPS.md) -- deliberately not touched.
class CreateScheduledJobDto {
}
exports.CreateScheduledJobDto = CreateScheduledJobDto;
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "jobNumber", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "description", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "jobType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(ScheduledJobPriority),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "priority", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(ScheduledJobStatus),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "scheduledDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "scheduledStartTime", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "scheduledEndTime", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "actualStartTime", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "actualEndTime", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "completionNotes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "location", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "clientId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "clientName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "projectId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    __metadata("design:type", Array)
], CreateScheduledJobDto.prototype, "requiredSkills", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    __metadata("design:type", Array)
], CreateScheduledJobDto.prototype, "requiredEquipment", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "recurringPattern", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateScheduledJobDto.prototype, "createdBy", void 0);
