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
exports.CreatePayrollPolicySettingDto = void 0;
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../common/is-uuid-like");
// All rates are optional -- "Do not invent Thailand-specific legal rates if
// the current system does not already define them." Leaving a rate unset
// keeps that component excluded from the calculation engine (with a
// warning), rather than the API silently substituting a guessed default.
class CreatePayrollPolicySettingDto {
}
exports.CreatePayrollPolicySettingDto = CreatePayrollPolicySettingDto;
__decorate([
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreatePayrollPolicySettingDto.prototype, "effectiveDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(1),
    __metadata("design:type", Number)
], CreatePayrollPolicySettingDto.prototype, "socialSecurityEmployeeRate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(1),
    __metadata("design:type", Number)
], CreatePayrollPolicySettingDto.prototype, "socialSecurityEmployerRate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreatePayrollPolicySettingDto.prototype, "socialSecuritySalaryCap", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayNotEmpty)(),
    (0, class_validator_1.IsString)({ each: true }),
    __metadata("design:type", Array)
], CreatePayrollPolicySettingDto.prototype, "socialSecurityEligibleEmploymentTypes", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.01),
    __metadata("design:type", Number)
], CreatePayrollPolicySettingDto.prototype, "overtimeRateMultiplier", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreatePayrollPolicySettingDto.prototype, "notes", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreatePayrollPolicySettingDto.prototype, "createdBy", void 0);
