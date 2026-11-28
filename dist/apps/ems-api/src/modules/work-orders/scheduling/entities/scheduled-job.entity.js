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
exports.ScheduledJob = void 0;
const typeorm_1 = require("typeorm");
// Maps to operations.scheduled_jobs in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let ScheduledJob = class ScheduledJob {
};
exports.ScheduledJob = ScheduledJob;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], ScheduledJob.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'job_number', type: 'text' }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "jobNumber", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'title', type: 'text' }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'job_type', type: 'text' }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "jobType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'priority', type: 'varchar' }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "priority", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'scheduled_date', type: 'date' }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "scheduledDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'scheduled_start_time', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], ScheduledJob.prototype, "scheduledStartTime", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'scheduled_end_time', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], ScheduledJob.prototype, "scheduledEndTime", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'actual_start_time', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], ScheduledJob.prototype, "actualStartTime", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'actual_end_time', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], ScheduledJob.prototype, "actualEndTime", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'completion_notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "completionNotes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'location', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "location", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'client_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "clientId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'client_name', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "clientName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'project_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'required_skills', type: 'text', array: true, nullable: true }),
    __metadata("design:type", Array)
], ScheduledJob.prototype, "requiredSkills", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'required_equipment', type: 'text', array: true, nullable: true }),
    __metadata("design:type", Array)
], ScheduledJob.prototype, "requiredEquipment", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'recurring_pattern', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "recurringPattern", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ScheduledJob.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ScheduledJob.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], ScheduledJob.prototype, "createdBy", void 0);
exports.ScheduledJob = ScheduledJob = __decorate([
    (0, typeorm_1.Entity)({ name: 'scheduled_jobs', schema: 'operations' })
], ScheduledJob);
