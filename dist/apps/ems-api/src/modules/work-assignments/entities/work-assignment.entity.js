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
exports.WorkAssignment = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.work_assignments in database/schema.sql (§31). Exactly one of
// projectId/workOrderId/scheduledJobId/taskId must be set -- enforced by the
// DB's chk_work_assignments_one_target CHECK, not TypeORM.
let WorkAssignment = class WorkAssignment {
};
exports.WorkAssignment = WorkAssignment;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], WorkAssignment.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_id', type: 'uuid' }),
    __metadata("design:type", String)
], WorkAssignment.prototype, "teamMemberId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'project_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkAssignment.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'work_order_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkAssignment.prototype, "workOrderId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'scheduled_job_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkAssignment.prototype, "scheduledJobId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'task_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkAssignment.prototype, "taskId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'is_primary', type: 'boolean' }),
    __metadata("design:type", Boolean)
], WorkAssignment.prototype, "isPrimary", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'assignment_role', type: 'text', nullable: true }),
    __metadata("design:type", String)
], WorkAssignment.prototype, "assignmentRole", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], WorkAssignment.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'assigned_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkAssignment.prototype, "assignedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'assigned_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkAssignment.prototype, "assignedBy", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkAssignment.prototype, "createdAt", void 0);
exports.WorkAssignment = WorkAssignment = __decorate([
    (0, typeorm_1.Entity)({ name: 'work_assignments', schema: 'hr' })
], WorkAssignment);
