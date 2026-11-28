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
exports.SafetyIncident = void 0;
const typeorm_1 = require("typeorm");
// Maps to operations.safety_incidents in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let SafetyIncident = class SafetyIncident {
};
exports.SafetyIncident = SafetyIncident;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], SafetyIncident.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'incident_number', type: 'text' }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "incidentNumber", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'title', type: 'text' }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'type', type: 'varchar' }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "type", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'severity', type: 'varchar' }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "severity", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'incident_date', type: 'date' }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "incidentDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'incident_time', type: 'time', nullable: true }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "incidentTime", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'location', type: 'text' }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "location", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reported_by', type: 'uuid' }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "reportedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'involved_persons', type: 'text', nullable: true }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "involvedPersons", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'witnesses', type: 'text', nullable: true }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "witnesses", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text' }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'immediate_actions', type: 'text', nullable: true }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "immediateActions", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'root_cause', type: 'text', nullable: true }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "rootCause", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'injury_details', type: 'text', nullable: true }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "injuryDetails", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'medical_attention', type: 'boolean', nullable: true }),
    __metadata("design:type", Boolean)
], SafetyIncident.prototype, "medicalAttention", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'lost_work_days', type: 'int', nullable: true }),
    __metadata("design:type", Number)
], SafetyIncident.prototype, "lostWorkDays", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'estimated_cost', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "estimatedCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'project_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'closed_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "closedDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'closed_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "closedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'attachments', type: 'jsonb' }),
    __metadata("design:type", Object)
], SafetyIncident.prototype, "attachments", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], SafetyIncident.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], SafetyIncident.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], SafetyIncident.prototype, "createdBy", void 0);
exports.SafetyIncident = SafetyIncident = __decorate([
    (0, typeorm_1.Entity)({ name: 'safety_incidents', schema: 'operations' })
], SafetyIncident);
