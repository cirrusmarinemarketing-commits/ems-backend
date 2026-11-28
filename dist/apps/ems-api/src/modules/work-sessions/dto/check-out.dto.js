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
exports.CheckOutDto = exports.JobStatusOutcome = void 0;
const class_validator_1 = require("class-validator");
// [§35] "Update the job status after Job Check-out." Restricted to the
// subset of values valid on BOTH operations.work_order_status and
// operations.scheduled_job_status (see create-work-order.dto.ts /
// create-scheduled-job.dto.ts) -- 'open' (work orders only) is deliberately
// excluded since it has no meaning as a checkout outcome. Applied only when
// the session's target is a workOrderId or scheduledJobId; ignored for a
// project/task target, which has no "job status" concept.
//
// [Technician two-layer check-in flow audit/fix] Still defined here (kept
// exported for ConfirmJobStatusDto to reuse, not duplicated) but no longer
// a field on THIS dto -- see that field's own removal note below.
var JobStatusOutcome;
(function (JobStatusOutcome) {
    JobStatusOutcome["IN_PROGRESS"] = "in_progress";
    JobStatusOutcome["ON_HOLD"] = "on_hold";
    JobStatusOutcome["COMPLETED"] = "completed";
    JobStatusOutcome["CANCELLED"] = "cancelled";
})(JobStatusOutcome || (exports.JobStatusOutcome = JobStatusOutcome = {}));
class CheckOutDto {
}
exports.CheckOutDto = CheckOutDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-90),
    (0, class_validator_1.Max)(90),
    __metadata("design:type", Number)
], CheckOutDto.prototype, "latitude", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-180),
    (0, class_validator_1.Max)(180),
    __metadata("design:type", Number)
], CheckOutDto.prototype, "longitude", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CheckOutDto.prototype, "accuracy", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CheckOutDto.prototype, "selfieStorageKey", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CheckOutDto.prototype, "notes", void 0);
