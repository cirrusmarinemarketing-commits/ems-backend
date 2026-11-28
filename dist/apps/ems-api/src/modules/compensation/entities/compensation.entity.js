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
exports.Compensation = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.compensation in database/schema.sql (§31). Pure-append salary
// history -- there is no end_date column; the row "current" as of any date
// is the one with the latest effective_date <= that date. Append-only at the
// DB level (trg_compensation_append_only), so this module only creates/reads.
let Compensation = class Compensation {
};
exports.Compensation = Compensation;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Compensation.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'employee_id', type: 'uuid' }),
    __metadata("design:type", String)
], Compensation.prototype, "employeeId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'compensation_type', type: 'varchar' }),
    __metadata("design:type", String)
], Compensation.prototype, "compensationType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'base_salary', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], Compensation.prototype, "baseSalary", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'payment_frequency', type: 'varchar' }),
    __metadata("design:type", String)
], Compensation.prototype, "paymentFrequency", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'effective_date', type: 'date' }),
    __metadata("design:type", String)
], Compensation.prototype, "effectiveDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Compensation.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Compensation.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], Compensation.prototype, "createdBy", void 0);
exports.Compensation = Compensation = __decorate([
    (0, typeorm_1.Entity)({ name: 'compensation', schema: 'hr' })
], Compensation);
