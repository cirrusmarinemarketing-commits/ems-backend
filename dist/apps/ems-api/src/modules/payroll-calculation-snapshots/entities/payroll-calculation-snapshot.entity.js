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
exports.PayrollCalculationSnapshot = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.payroll_calculation_snapshots in database/schema.sql (§32) --
// the frozen calculation inputs behind one hr.payroll_records row. Written
// only by PayrollPeriodService.calculate() (never directly via a public
// write endpoint); read here for the Accountant's calculation-breakdown
// view. One row per payroll record (UNIQUE payroll_record_id) -- a
// recalculation replaces it, same as payroll_line_items.
let PayrollCalculationSnapshot = class PayrollCalculationSnapshot {
};
exports.PayrollCalculationSnapshot = PayrollCalculationSnapshot;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'payroll_record_id', type: 'uuid' }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "payrollRecordId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'working_schedule_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "workingScheduleId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'policy_settings_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "policySettingsId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'working_days_per_week_used', type: 'smallint', nullable: true }),
    __metadata("design:type", Number)
], PayrollCalculationSnapshot.prototype, "workingDaysPerWeekUsed", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'hours_per_day_used', type: 'numeric', precision: 4, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "hoursPerDayUsed", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'working_days_in_period', type: 'numeric', precision: 5, scale: 2 }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "workingDaysInPeriod", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'expected_hours', type: 'numeric', precision: 8, scale: 2 }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "expectedHours", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'actual_hours', type: 'numeric', precision: 8, scale: 2 }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "actualHours", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'overtime_hours', type: 'numeric', precision: 8, scale: 2 }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "overtimeHours", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'overtime_rate_multiplier_used', type: 'numeric', precision: 5, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "overtimeRateMultiplierUsed", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'paid_leave_days', type: 'numeric', precision: 5, scale: 2 }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "paidLeaveDays", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unpaid_leave_days', type: 'numeric', precision: 5, scale: 2 }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "unpaidLeaveDays", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'absent_days', type: 'numeric', precision: 5, scale: 2 }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "absentDays", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'social_security_eligible', type: 'boolean' }),
    __metadata("design:type", Boolean)
], PayrollCalculationSnapshot.prototype, "socialSecurityEligible", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'social_security_rate_used', type: 'numeric', precision: 6, scale: 4, nullable: true }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "socialSecurityRateUsed", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'social_security_base_used', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "socialSecurityBaseUsed", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], PayrollCalculationSnapshot.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], PayrollCalculationSnapshot.prototype, "createdBy", void 0);
exports.PayrollCalculationSnapshot = PayrollCalculationSnapshot = __decorate([
    (0, typeorm_1.Entity)({ name: 'payroll_calculation_snapshots', schema: 'hr' })
], PayrollCalculationSnapshot);
