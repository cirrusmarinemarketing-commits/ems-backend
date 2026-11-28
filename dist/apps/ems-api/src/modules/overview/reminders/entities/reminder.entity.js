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
exports.Reminder = void 0;
const typeorm_1 = require("typeorm");
// Maps to core.reminders in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let Reminder = class Reminder {
};
exports.Reminder = Reminder;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Reminder.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'title', type: 'text' }),
    __metadata("design:type", String)
], Reminder.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Reminder.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'due_date', type: 'date' }),
    __metadata("design:type", String)
], Reminder.prototype, "dueDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'due_time', type: 'time', nullable: true }),
    __metadata("design:type", String)
], Reminder.prototype, "dueTime", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'priority', type: 'varchar' }),
    __metadata("design:type", String)
], Reminder.prototype, "priority", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], Reminder.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'recurrence', type: 'varchar' }),
    __metadata("design:type", String)
], Reminder.prototype, "recurrence", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'snoozed_until', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], Reminder.prototype, "snoozedUntil", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'completed_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], Reminder.prototype, "completedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notify_via_app', type: 'boolean' }),
    __metadata("design:type", Boolean)
], Reminder.prototype, "notifyViaApp", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'module_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Reminder.prototype, "moduleId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'entity_name', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Reminder.prototype, "entityName", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Reminder.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Reminder.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], Reminder.prototype, "createdBy", void 0);
exports.Reminder = Reminder = __decorate([
    (0, typeorm_1.Entity)({ name: 'reminders', schema: 'core' })
], Reminder);
