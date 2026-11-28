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
exports.PayrollPolicySetting = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.payroll_policy_settings in database/schema.sql (§32). Every
// rate is nullable -- NULL means "not yet configured", and the payroll
// calculation engine skips that component (with a warning) rather than
// guessing a legal rate this codebase never defined. Append-only, same
// resolution pattern as hr.compensation (latest effective_date <= as-of).
let PayrollPolicySetting = class PayrollPolicySetting {
};
exports.PayrollPolicySetting = PayrollPolicySetting;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], PayrollPolicySetting.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'effective_date', type: 'date' }),
    __metadata("design:type", String)
], PayrollPolicySetting.prototype, "effectiveDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'social_security_employee_rate', type: 'numeric', precision: 6, scale: 4, nullable: true }),
    __metadata("design:type", String)
], PayrollPolicySetting.prototype, "socialSecurityEmployeeRate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'social_security_employer_rate', type: 'numeric', precision: 6, scale: 4, nullable: true }),
    __metadata("design:type", String)
], PayrollPolicySetting.prototype, "socialSecurityEmployerRate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'social_security_salary_cap', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollPolicySetting.prototype, "socialSecuritySalaryCap", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'social_security_eligible_employment_types', type: 'text', array: true }),
    __metadata("design:type", Array)
], PayrollPolicySetting.prototype, "socialSecurityEligibleEmploymentTypes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'overtime_rate_multiplier', type: 'numeric', precision: 5, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollPolicySetting.prototype, "overtimeRateMultiplier", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], PayrollPolicySetting.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], PayrollPolicySetting.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], PayrollPolicySetting.prototype, "createdBy", void 0);
exports.PayrollPolicySetting = PayrollPolicySetting = __decorate([
    (0, typeorm_1.Entity)({ name: 'payroll_policy_settings', schema: 'hr' })
], PayrollPolicySetting);
