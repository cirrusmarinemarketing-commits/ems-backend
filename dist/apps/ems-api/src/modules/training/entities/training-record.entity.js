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
exports.TrainingRecord = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.training_records in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let TrainingRecord = class TrainingRecord {
};
exports.TrainingRecord = TrainingRecord;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], TrainingRecord.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'title', type: 'text' }),
    __metadata("design:type", String)
], TrainingRecord.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'category', type: 'varchar' }),
    __metadata("design:type", String)
], TrainingRecord.prototype, "category", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'type', type: 'varchar' }),
    __metadata("design:type", String)
], TrainingRecord.prototype, "type", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'provider', type: 'text', nullable: true }),
    __metadata("design:type", String)
], TrainingRecord.prototype, "provider", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'trainer_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], TrainingRecord.prototype, "trainerId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'scheduled_date', type: 'date' }),
    __metadata("design:type", String)
], TrainingRecord.prototype, "scheduledDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'completed_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], TrainingRecord.prototype, "completedDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'duration_hours', type: 'numeric', precision: 6, scale: 2 }),
    __metadata("design:type", String)
], TrainingRecord.prototype, "durationHours", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'location', type: 'text', nullable: true }),
    __metadata("design:type", String)
], TrainingRecord.prototype, "location", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text', nullable: true }),
    __metadata("design:type", String)
], TrainingRecord.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], TrainingRecord.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'max_participants', type: 'int', nullable: true }),
    __metadata("design:type", Number)
], TrainingRecord.prototype, "maxParticipants", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'cost', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], TrainingRecord.prototype, "cost", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], TrainingRecord.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], TrainingRecord.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], TrainingRecord.prototype, "createdBy", void 0);
exports.TrainingRecord = TrainingRecord = __decorate([
    (0, typeorm_1.Entity)({ name: 'training_records', schema: 'hr' })
], TrainingRecord);
