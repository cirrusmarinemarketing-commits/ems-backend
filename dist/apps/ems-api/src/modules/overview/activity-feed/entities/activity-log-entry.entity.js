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
exports.ActivityLogEntry = void 0;
const typeorm_1 = require("typeorm");
// Maps to core.activity_log in database/schema.sql. Append-only: no updated_at column (rows are never mutated after insert).
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let ActivityLogEntry = class ActivityLogEntry {
};
exports.ActivityLogEntry = ActivityLogEntry;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], ActivityLogEntry.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'actor_user_id', type: 'uuid' }),
    __metadata("design:type", String)
], ActivityLogEntry.prototype, "actorUserId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'module_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ActivityLogEntry.prototype, "moduleId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'action', type: 'text' }),
    __metadata("design:type", String)
], ActivityLogEntry.prototype, "action", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'entity_type', type: 'text' }),
    __metadata("design:type", String)
], ActivityLogEntry.prototype, "entityType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'entity_id', type: 'text' }),
    __metadata("design:type", String)
], ActivityLogEntry.prototype, "entityId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'entity_title', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ActivityLogEntry.prototype, "entityTitle", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text' }),
    __metadata("design:type", String)
], ActivityLogEntry.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'link', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ActivityLogEntry.prototype, "link", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ActivityLogEntry.prototype, "createdAt", void 0);
exports.ActivityLogEntry = ActivityLogEntry = __decorate([
    (0, typeorm_1.Entity)({ name: 'activity_log', schema: 'core' })
], ActivityLogEntry);
