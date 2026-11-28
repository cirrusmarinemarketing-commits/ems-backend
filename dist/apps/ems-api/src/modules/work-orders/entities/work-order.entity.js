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
exports.WorkOrder = void 0;
const typeorm_1 = require("typeorm");
let WorkOrder = class WorkOrder {
};
exports.WorkOrder = WorkOrder;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], WorkOrder.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'number', type: 'text' }),
    __metadata("design:type", String)
], WorkOrder.prototype, "number", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'title', type: 'text' }),
    __metadata("design:type", String)
], WorkOrder.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text', nullable: true }),
    __metadata("design:type", String)
], WorkOrder.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'type', type: 'varchar' }),
    __metadata("design:type", String)
], WorkOrder.prototype, "type", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'job_system', type: 'varchar', nullable: true }),
    __metadata("design:type", String)
], WorkOrder.prototype, "jobSystem", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'work_type_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkOrder.prototype, "workTypeId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'priority', type: 'varchar' }),
    __metadata("design:type", String)
], WorkOrder.prototype, "priority", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], WorkOrder.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'asset_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkOrder.prototype, "assetId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'project_id', type: 'uuid' }),
    __metadata("design:type", String)
], WorkOrder.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'assigned_to', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkOrder.prototype, "assignedTo", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'requested_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], WorkOrder.prototype, "requestedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'schedule_start', type: 'date' }),
    __metadata("design:type", String)
], WorkOrder.prototype, "scheduleStart", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'schedule_end', type: 'date' }),
    __metadata("design:type", String)
], WorkOrder.prototype, "scheduleEnd", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'billable', type: 'boolean' }),
    __metadata("design:type", Boolean)
], WorkOrder.prototype, "billable", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'completed_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], WorkOrder.prototype, "completedDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'estimated_hours', type: 'numeric', precision: 6, scale: 2, nullable: true }),
    __metadata("design:type", String)
], WorkOrder.prototype, "estimatedHours", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'actual_hours', type: 'numeric', precision: 6, scale: 2, nullable: true }),
    __metadata("design:type", String)
], WorkOrder.prototype, "actualHours", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'estimated_cost', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], WorkOrder.prototype, "estimatedCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'actual_cost', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], WorkOrder.prototype, "actualCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], WorkOrder.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkOrder.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkOrder.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], WorkOrder.prototype, "createdBy", void 0);
exports.WorkOrder = WorkOrder = __decorate([
    (0, typeorm_1.Entity)({ name: 'work_orders', schema: 'operations' })
], WorkOrder);
