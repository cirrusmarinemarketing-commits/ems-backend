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
exports.PayrollRecord = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.payroll_records in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let PayrollRecord = class PayrollRecord {
};
exports.PayrollRecord = PayrollRecord;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], PayrollRecord.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'employee_id', type: 'uuid' }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "employeeId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'department', type: 'text', nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "department", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'role', type: 'text', nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "role", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'pay_period_start', type: 'date' }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "payPeriodStart", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'pay_period_end', type: 'date' }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "payPeriodEnd", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'pay_date', type: 'date' }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "payDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'pay_type', type: 'varchar' }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "payType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'basic_pay', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "basicPay", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'overtime', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "overtime", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'bonus', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "bonus", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'commission', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "commission", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'allowances', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "allowances", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'gross_pay', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "grossPay", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'tax_deduction', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "taxDeduction", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'social_security', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "socialSecurity", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'health_insurance', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "healthInsurance", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'other_deductions', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "otherDeductions", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total_deductions', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "totalDeductions", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'net_pay', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "netPay", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'hours_worked', type: 'numeric', precision: 6, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "hoursWorked", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'hourly_rate', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "hourlyRate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], PayrollRecord.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], PayrollRecord.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "createdBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'payroll_period_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "payrollPeriodId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'adjusts_record_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "adjustsRecordId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reviewed_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], PayrollRecord.prototype, "reviewedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reviewed_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "reviewedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'approved_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], PayrollRecord.prototype, "approvedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'approved_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], PayrollRecord.prototype, "approvedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'paid_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], PayrollRecord.prototype, "paidAt", void 0);
exports.PayrollRecord = PayrollRecord = __decorate([
    (0, typeorm_1.Entity)({ name: 'payroll_records', schema: 'hr' })
], PayrollRecord);
