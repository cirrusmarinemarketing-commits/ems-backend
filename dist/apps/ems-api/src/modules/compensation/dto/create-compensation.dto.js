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
exports.CreateCompensationDto = exports.PaymentFrequency = exports.CompensationType = void 0;
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../common/is-uuid-like");
var CompensationType;
(function (CompensationType) {
    CompensationType["SALARY"] = "salary";
    CompensationType["HOURLY"] = "hourly";
    CompensationType["CONTRACTOR"] = "contractor";
    CompensationType["COMMISSION"] = "commission";
})(CompensationType || (exports.CompensationType = CompensationType = {}));
var PaymentFrequency;
(function (PaymentFrequency) {
    PaymentFrequency["MONTHLY"] = "monthly";
    PaymentFrequency["BIWEEKLY"] = "biweekly";
    PaymentFrequency["WEEKLY"] = "weekly";
    PaymentFrequency["HOURLY"] = "hourly";
})(PaymentFrequency || (exports.PaymentFrequency = PaymentFrequency = {}));
class CreateCompensationDto {
}
exports.CreateCompensationDto = CreateCompensationDto;
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateCompensationDto.prototype, "employeeId", void 0);
__decorate([
    (0, class_validator_1.IsEnum)(CompensationType),
    __metadata("design:type", String)
], CreateCompensationDto.prototype, "compensationType", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateCompensationDto.prototype, "baseSalary", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(PaymentFrequency),
    __metadata("design:type", String)
], CreateCompensationDto.prototype, "paymentFrequency", void 0);
__decorate([
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateCompensationDto.prototype, "effectiveDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateCompensationDto.prototype, "notes", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateCompensationDto.prototype, "createdBy", void 0);
