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
exports.ClockAttendance = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.clock_attendance in database/schema.sql (§33) -- the
// IMMUTABLE, append-only check-in/check-out event log (the real Attendance
// architecture's source of truth; see the large comment above this table in
// schema.sql for how it relates to hr.attendance_records and
// hr.work_sessions). Never updated/deleted at the DB level
// (trg_clock_attendance_append_only), so this module only ever creates/reads.
let ClockAttendance = class ClockAttendance {
    // [One user column per person link] employee_id was dropped (it was
    // always equal to user_id in practice -- ClockAttendanceController's
    // resolveSelf() only ever lets a caller clock themselves in/out, so
    // employeeId/userId/createdBy were always the same id on every real
    // write; see PROGRESS_LOG.md v30). Kept as a computed alias of userId
    // so the JSON response shape (and any existing caller reading
    // .employeeId off an already-loaded row) is unchanged.
    get employeeId() {
        return this.userId;
    }
    toJSON() {
        return {
            id: this.id,
            employeeId: this.employeeId,
            userId: this.userId,
            employeeName: this.employeeName,
            clockType: this.clockType,
            timestamp: this.timestamp,
            workingScheduleId: this.workingScheduleId,
            lateMinutes: this.lateMinutes,
            earlyDepartureMinutes: this.earlyDepartureMinutes,
            overtimeMinutes: this.overtimeMinutes,
            checkoutType: this.checkoutType,
            selfieStorageKey: this.selfieStorageKey,
            latitude: this.latitude,
            longitude: this.longitude,
            accuracy: this.accuracy,
            biometricVerified: this.biometricVerified,
            notes: this.notes,
            createdAt: this.createdAt,
            createdBy: this.createdBy,
        };
    }
};
exports.ClockAttendance = ClockAttendance;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], ClockAttendance.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_id', type: 'uuid' }),
    __metadata("design:type", String)
], ClockAttendance.prototype, "userId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'clock_type', type: 'varchar' }),
    __metadata("design:type", String)
], ClockAttendance.prototype, "clockType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'timestamp', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ClockAttendance.prototype, "timestamp", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'working_schedule_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ClockAttendance.prototype, "workingScheduleId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'late_minutes', type: 'numeric', precision: 6, scale: 2, nullable: true }),
    __metadata("design:type", String)
], ClockAttendance.prototype, "lateMinutes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'early_departure_minutes', type: 'numeric', precision: 6, scale: 2, nullable: true }),
    __metadata("design:type", String)
], ClockAttendance.prototype, "earlyDepartureMinutes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'overtime_minutes', type: 'numeric', precision: 6, scale: 2, nullable: true }),
    __metadata("design:type", String)
], ClockAttendance.prototype, "overtimeMinutes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'checkout_type', type: 'varchar', nullable: true }),
    __metadata("design:type", String)
], ClockAttendance.prototype, "checkoutType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'selfie_storage_key', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ClockAttendance.prototype, "selfieStorageKey", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'latitude', type: 'numeric', precision: 9, scale: 6, nullable: true }),
    __metadata("design:type", String)
], ClockAttendance.prototype, "latitude", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'longitude', type: 'numeric', precision: 9, scale: 6, nullable: true }),
    __metadata("design:type", String)
], ClockAttendance.prototype, "longitude", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'accuracy', type: 'numeric', precision: 8, scale: 2, nullable: true }),
    __metadata("design:type", String)
], ClockAttendance.prototype, "accuracy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'biometric_verified', type: 'boolean' }),
    __metadata("design:type", Boolean)
], ClockAttendance.prototype, "biometricVerified", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ClockAttendance.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ClockAttendance.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], ClockAttendance.prototype, "createdBy", void 0);
exports.ClockAttendance = ClockAttendance = __decorate([
    (0, typeorm_1.Entity)({ name: 'clock_attendance', schema: 'hr' })
], ClockAttendance);
