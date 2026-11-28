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
exports.WorkProgressUpdate = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.work_progress_updates in database/schema.sql (§31). Append-only
// -- trg_work_progress_append_only rejects any UPDATE/DELETE at the DB level,
// so this module only ever creates and reads rows.
let WorkProgressUpdate = class WorkProgressUpdate {
};
exports.WorkProgressUpdate = WorkProgressUpdate;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], WorkProgressUpdate.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_id', type: 'uuid' }),
    __metadata("design:type", String)
], WorkProgressUpdate.prototype, "teamMemberId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'project_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkProgressUpdate.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'work_order_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkProgressUpdate.prototype, "workOrderId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'scheduled_job_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkProgressUpdate.prototype, "scheduledJobId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'task_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkProgressUpdate.prototype, "taskId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'progress_percent', type: 'smallint', nullable: true }),
    __metadata("design:type", Number)
], WorkProgressUpdate.prototype, "progressPercent", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'text', nullable: true }),
    __metadata("design:type", String)
], WorkProgressUpdate.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], WorkProgressUpdate.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'occurred_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkProgressUpdate.prototype, "occurredAt", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkProgressUpdate.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], WorkProgressUpdate.prototype, "createdBy", void 0);
exports.WorkProgressUpdate = WorkProgressUpdate = __decorate([
    (0, typeorm_1.Entity)({ name: 'work_progress_updates', schema: 'hr' })
], WorkProgressUpdate);
