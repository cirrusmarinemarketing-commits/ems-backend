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
exports.PayrollComponent = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.payroll_components in database/schema.sql (§31) -- the
// configurable earning/deduction catalog referenced by hr.payroll_line_items
// so payroll calculation isn't hard-coded to a fixed set of earning/
// deduction types (DATABASE_V3.md §31 -- "Prefer a configurable payroll
// component structure").
let PayrollComponent = class PayrollComponent {
};
exports.PayrollComponent = PayrollComponent;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], PayrollComponent.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'code', type: 'text' }),
    __metadata("design:type", String)
], PayrollComponent.prototype, "code", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'name', type: 'text' }),
    __metadata("design:type", String)
], PayrollComponent.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'component_type', type: 'varchar' }),
    __metadata("design:type", String)
], PayrollComponent.prototype, "componentType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'is_statutory', type: 'boolean' }),
    __metadata("design:type", Boolean)
], PayrollComponent.prototype, "isStatutory", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'is_active', type: 'boolean' }),
    __metadata("design:type", Boolean)
], PayrollComponent.prototype, "isActive", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text', nullable: true }),
    __metadata("design:type", String)
], PayrollComponent.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], PayrollComponent.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], PayrollComponent.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], PayrollComponent.prototype, "createdBy", void 0);
exports.PayrollComponent = PayrollComponent = __decorate([
    (0, typeorm_1.Entity)({ name: 'payroll_components', schema: 'hr' })
], PayrollComponent);
