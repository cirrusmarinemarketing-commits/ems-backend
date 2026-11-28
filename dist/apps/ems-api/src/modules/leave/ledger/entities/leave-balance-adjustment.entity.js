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
exports.LeaveBalanceAdjustment = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.leave_balance_adjustments in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let LeaveBalanceAdjustment = class LeaveBalanceAdjustment {
};
exports.LeaveBalanceAdjustment = LeaveBalanceAdjustment;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], LeaveBalanceAdjustment.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'employee_id', type: 'uuid' }),
    __metadata("design:type", String)
], LeaveBalanceAdjustment.prototype, "employeeId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'year', type: 'int' }),
    __metadata("design:type", Number)
], LeaveBalanceAdjustment.prototype, "year", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'leave_type', type: 'varchar' }),
    __metadata("design:type", String)
], LeaveBalanceAdjustment.prototype, "leaveType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'amount', type: 'numeric', precision: 6, scale: 2 }),
    __metadata("design:type", String)
], LeaveBalanceAdjustment.prototype, "amount", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reason', type: 'text' }),
    __metadata("design:type", String)
], LeaveBalanceAdjustment.prototype, "reason", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'related_leave_request_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], LeaveBalanceAdjustment.prototype, "relatedLeaveRequestId", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], LeaveBalanceAdjustment.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], LeaveBalanceAdjustment.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], LeaveBalanceAdjustment.prototype, "createdBy", void 0);
exports.LeaveBalanceAdjustment = LeaveBalanceAdjustment = __decorate([
    (0, typeorm_1.Entity)({ name: 'leave_balance_adjustments', schema: 'hr' })
], LeaveBalanceAdjustment);
