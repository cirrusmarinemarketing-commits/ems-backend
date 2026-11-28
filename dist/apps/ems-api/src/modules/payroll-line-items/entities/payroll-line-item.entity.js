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
exports.PayrollLineItem = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.payroll_line_items in database/schema.sql (§31) -- the
// auditable earnings/deductions breakdown behind a single hr.payroll_records
// row (DATABASE_V3.md §31 -- "preserve the calculation breakdown", not just
// a final net_pay number). component_code_snapshot/component_name_snapshot
// are frozen at write time so a later rename/deactivation of the catalog
// entry in hr.payroll_components never rewrites historical payroll.
let PayrollLineItem = class PayrollLineItem {
};
exports.PayrollLineItem = PayrollLineItem;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], PayrollLineItem.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'payroll_record_id', type: 'uuid' }),
    __metadata("design:type", String)
], PayrollLineItem.prototype, "payrollRecordId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'component_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], PayrollLineItem.prototype, "componentId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'component_code_snapshot', type: 'text' }),
    __metadata("design:type", String)
], PayrollLineItem.prototype, "componentCodeSnapshot", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'component_name_snapshot', type: 'text' }),
    __metadata("design:type", String)
], PayrollLineItem.prototype, "componentNameSnapshot", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'component_type', type: 'varchar' }),
    __metadata("design:type", String)
], PayrollLineItem.prototype, "componentType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'amount', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], PayrollLineItem.prototype, "amount", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], PayrollLineItem.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], PayrollLineItem.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], PayrollLineItem.prototype, "createdBy", void 0);
exports.PayrollLineItem = PayrollLineItem = __decorate([
    (0, typeorm_1.Entity)({ name: 'payroll_line_items', schema: 'hr' })
], PayrollLineItem);
