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
exports.MaintenanceSchedule = void 0;
const typeorm_1 = require("typeorm");
// Maps to operations.maintenance_schedules in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let MaintenanceSchedule = class MaintenanceSchedule {
};
exports.MaintenanceSchedule = MaintenanceSchedule;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'title', type: 'text' }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text', nullable: true }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'asset_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "assetId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'type', type: 'varchar' }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "type", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'frequency', type: 'varchar' }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "frequency", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'scheduled_date', type: 'date' }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "scheduledDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'next_due_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "nextDueDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'priority', type: 'varchar' }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "priority", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'assigned_to', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "assignedTo", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'estimated_cost', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "estimatedCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'actual_cost', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "actualCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'estimated_duration', type: 'numeric', precision: 6, scale: 2, nullable: true }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "estimatedDuration", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'completed_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "completedDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'completion_notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "completionNotes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], MaintenanceSchedule.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], MaintenanceSchedule.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], MaintenanceSchedule.prototype, "createdBy", void 0);
exports.MaintenanceSchedule = MaintenanceSchedule = __decorate([
    (0, typeorm_1.Entity)({ name: 'maintenance_schedules', schema: 'operations' })
], MaintenanceSchedule);
