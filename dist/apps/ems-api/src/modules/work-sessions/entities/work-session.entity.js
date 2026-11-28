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
exports.WorkSession = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.work_sessions in database/schema.sql (§31) -- the real
// check-in/check-out ledger. Exactly one of projectId/workOrderId/
// scheduledJobId/taskId must be set (chk_work_sessions_one_target), and at
// most one row per team_member_id may have checkOutAt IS NULL at a time
// (idx_work_sessions_one_open_per_employee, a partial unique index).
let WorkSession = class WorkSession {
};
exports.WorkSession = WorkSession;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], WorkSession.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_id', type: 'uuid' }),
    __metadata("design:type", String)
], WorkSession.prototype, "teamMemberId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'project_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'work_order_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "workOrderId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'scheduled_job_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "scheduledJobId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'task_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "taskId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], WorkSession.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'check_in_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkSession.prototype, "checkInAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'started_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], WorkSession.prototype, "startedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'check_in_selfie_storage_key', type: 'text', nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "checkInSelfieStorageKey", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'check_in_latitude', type: 'numeric', precision: 9, scale: 6, nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "checkInLatitude", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'check_in_longitude', type: 'numeric', precision: 9, scale: 6, nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "checkInLongitude", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'check_in_accuracy', type: 'numeric', precision: 8, scale: 2, nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "checkInAccuracy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'check_out_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], WorkSession.prototype, "checkOutAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'checkout_type', type: 'varchar' }),
    __metadata("design:type", String)
], WorkSession.prototype, "checkoutType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'check_out_selfie_storage_key', type: 'text', nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "checkOutSelfieStorageKey", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'check_out_latitude', type: 'numeric', precision: 9, scale: 6, nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "checkOutLatitude", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'check_out_longitude', type: 'numeric', precision: 9, scale: 6, nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "checkOutLongitude", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'check_out_accuracy', type: 'numeric', precision: 8, scale: 2, nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "checkOutAccuracy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'job_status_at_checkout', type: 'text', nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "jobStatusAtCheckout", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'duration_minutes', type: 'numeric', precision: 8, scale: 2, nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "durationMinutes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], WorkSession.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkSession.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkSession.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], WorkSession.prototype, "createdBy", void 0);
exports.WorkSession = WorkSession = __decorate([
    (0, typeorm_1.Entity)({ name: 'work_sessions', schema: 'hr' })
], WorkSession);
