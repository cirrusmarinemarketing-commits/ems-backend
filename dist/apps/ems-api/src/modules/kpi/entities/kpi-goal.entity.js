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
exports.KpiGoal = void 0;
const typeorm_1 = require("typeorm");
// Maps to performance.kpi_goals in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let KpiGoal = class KpiGoal {
};
exports.KpiGoal = KpiGoal;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], KpiGoal.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'title', type: 'text' }),
    __metadata("design:type", String)
], KpiGoal.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text', nullable: true }),
    __metadata("design:type", String)
], KpiGoal.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'category', type: 'text' }),
    __metadata("design:type", String)
], KpiGoal.prototype, "category", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'metric_type', type: 'text' }),
    __metadata("design:type", String)
], KpiGoal.prototype, "metricType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit', type: 'text', nullable: true }),
    __metadata("design:type", String)
], KpiGoal.prototype, "unit", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'target_value', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], KpiGoal.prototype, "targetValue", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'current_value', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], KpiGoal.prototype, "currentValue", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'start_date', type: 'date' }),
    __metadata("design:type", String)
], KpiGoal.prototype, "startDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'end_date', type: 'date' }),
    __metadata("design:type", String)
], KpiGoal.prototype, "endDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'frequency', type: 'text' }),
    __metadata("design:type", String)
], KpiGoal.prototype, "frequency", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'assigned_to', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], KpiGoal.prototype, "assignedTo", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'project_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], KpiGoal.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], KpiGoal.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'milestones', type: 'jsonb', nullable: true }),
    __metadata("design:type", Object)
], KpiGoal.prototype, "milestones", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], KpiGoal.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], KpiGoal.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], KpiGoal.prototype, "createdBy", void 0);
exports.KpiGoal = KpiGoal = __decorate([
    (0, typeorm_1.Entity)({ name: 'kpi_goals', schema: 'performance' })
], KpiGoal);
