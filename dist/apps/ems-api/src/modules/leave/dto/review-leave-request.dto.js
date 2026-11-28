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
exports.RejectLeaveRequestDto = exports.ApproveLeaveRequestDto = exports.LeavePayrollTreatment = void 0;
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../common/is-uuid-like");
var LeavePayrollTreatment;
(function (LeavePayrollTreatment) {
    LeavePayrollTreatment["PAID"] = "paid";
    LeavePayrollTreatment["UNPAID"] = "unpaid";
})(LeavePayrollTreatment || (exports.LeavePayrollTreatment = LeavePayrollTreatment = {}));
// The approval action -- the only place payrollTreatment can ever be set,
// and only an Accountant/authorized reviewer calls it, never the requesting
// employee. Required (not optional): "Only APPROVED leave should affect
// payroll" means every approval must make this decision explicit.
class ApproveLeaveRequestDto {
}
exports.ApproveLeaveRequestDto = ApproveLeaveRequestDto;
__decorate([
    (0, class_validator_1.IsEnum)(LeavePayrollTreatment),
    __metadata("design:type", String)
], ApproveLeaveRequestDto.prototype, "payrollTreatment", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ApproveLeaveRequestDto.prototype, "reviewNote", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], ApproveLeaveRequestDto.prototype, "reviewedBy", void 0);
class RejectLeaveRequestDto {
}
exports.RejectLeaveRequestDto = RejectLeaveRequestDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], RejectLeaveRequestDto.prototype, "reviewNote", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], RejectLeaveRequestDto.prototype, "reviewedBy", void 0);
