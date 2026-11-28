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
exports.WorkingSchedule = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.working_schedules in database/schema.sql (§32). Pure-append
// schedule history -- there is no end_date column; the row "current" as of
// any date is the one with the latest effective_date <= that date (same
// resolution pattern as hr.compensation). Append-only at the DB level
// (trg_working_schedule_append_only), so this module only creates/reads.
let WorkingSchedule = class WorkingSchedule {
};
exports.WorkingSchedule = WorkingSchedule;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], WorkingSchedule.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'employee_id', type: 'uuid' }),
    __metadata("design:type", String)
], WorkingSchedule.prototype, "employeeId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'working_days_per_week', type: 'smallint' }),
    __metadata("design:type", Number)
], WorkingSchedule.prototype, "workingDaysPerWeek", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'hours_per_day', type: 'numeric', precision: 4, scale: 2 }),
    __metadata("design:type", String)
], WorkingSchedule.prototype, "hoursPerDay", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'start_time', type: 'time', nullable: true }),
    __metadata("design:type", String)
], WorkingSchedule.prototype, "startTime", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'end_time', type: 'time', nullable: true }),
    __metadata("design:type", String)
], WorkingSchedule.prototype, "endTime", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'effective_date', type: 'date' }),
    __metadata("design:type", String)
], WorkingSchedule.prototype, "effectiveDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], WorkingSchedule.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkingSchedule.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], WorkingSchedule.prototype, "createdBy", void 0);
exports.WorkingSchedule = WorkingSchedule = __decorate([
    (0, typeorm_1.Entity)({ name: 'working_schedules', schema: 'hr' })
], WorkingSchedule);
