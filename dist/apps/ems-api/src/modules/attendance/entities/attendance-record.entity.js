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
exports.AttendanceRecord = void 0;
const typeorm_1 = require("typeorm");
let AttendanceRecord = class AttendanceRecord {
};
exports.AttendanceRecord = AttendanceRecord;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], AttendanceRecord.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'employee_id', type: 'uuid' }),
    __metadata("design:type", String)
], AttendanceRecord.prototype, "employeeId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'date', type: 'date' }),
    __metadata("design:type", String)
], AttendanceRecord.prototype, "date", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], AttendanceRecord.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'check_in_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], AttendanceRecord.prototype, "checkInAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'check_out_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], AttendanceRecord.prototype, "checkOutAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'hours_worked', type: 'numeric', precision: 6, scale: 2, nullable: true }),
    __metadata("design:type", String)
], AttendanceRecord.prototype, "hoursWorked", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'overtime_hours', type: 'numeric', precision: 6, scale: 2, nullable: true }),
    __metadata("design:type", String)
], AttendanceRecord.prototype, "overtimeHours", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'leave_type', type: 'text', nullable: true }),
    __metadata("design:type", String)
], AttendanceRecord.prototype, "leaveType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], AttendanceRecord.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], AttendanceRecord.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], AttendanceRecord.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], AttendanceRecord.prototype, "createdBy", void 0);
exports.AttendanceRecord = AttendanceRecord = __decorate([
    (0, typeorm_1.Entity)({ name: 'attendance_records', schema: 'hr' })
], AttendanceRecord);
