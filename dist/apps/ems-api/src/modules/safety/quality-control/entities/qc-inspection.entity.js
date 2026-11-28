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
exports.QcInspection = void 0;
const typeorm_1 = require("typeorm");
// Maps to operations.qc_inspections in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let QcInspection = class QcInspection {
};
exports.QcInspection = QcInspection;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], QcInspection.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'inspection_number', type: 'text' }),
    __metadata("design:type", String)
], QcInspection.prototype, "inspectionNumber", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'title', type: 'text' }),
    __metadata("design:type", String)
], QcInspection.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'type', type: 'varchar' }),
    __metadata("design:type", String)
], QcInspection.prototype, "type", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], QcInspection.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'priority', type: 'varchar' }),
    __metadata("design:type", String)
], QcInspection.prototype, "priority", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'scheduled_date', type: 'date' }),
    __metadata("design:type", String)
], QcInspection.prototype, "scheduledDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'completed_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], QcInspection.prototype, "completedDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'inspector', type: 'uuid' }),
    __metadata("design:type", String)
], QcInspection.prototype, "inspector", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'project_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], QcInspection.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'work_order_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], QcInspection.prototype, "workOrderId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'asset_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], QcInspection.prototype, "assetId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'overall_score', type: 'numeric', precision: 5, scale: 2, nullable: true }),
    __metadata("design:type", String)
], QcInspection.prototype, "overallScore", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'findings', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QcInspection.prototype, "findings", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'corrective_actions', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QcInspection.prototype, "correctiveActions", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'follow_up_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], QcInspection.prototype, "followUpDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'attachments', type: 'jsonb' }),
    __metadata("design:type", Object)
], QcInspection.prototype, "attachments", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QcInspection.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], QcInspection.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], QcInspection.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], QcInspection.prototype, "createdBy", void 0);
exports.QcInspection = QcInspection = __decorate([
    (0, typeorm_1.Entity)({ name: 'qc_inspections', schema: 'operations' })
], QcInspection);
