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
exports.ToolMaintenance = void 0;
const typeorm_1 = require("typeorm");
// Maps to assets.tool_maintenance in database/schema.sql. Child table with an independent lifecycle (no created_by column).
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let ToolMaintenance = class ToolMaintenance {
};
exports.ToolMaintenance = ToolMaintenance;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], ToolMaintenance.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'tool_id', type: 'uuid' }),
    __metadata("design:type", String)
], ToolMaintenance.prototype, "toolId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'type', type: 'varchar' }),
    __metadata("design:type", String)
], ToolMaintenance.prototype, "type", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], ToolMaintenance.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text' }),
    __metadata("design:type", String)
], ToolMaintenance.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'scheduled_date', type: 'date' }),
    __metadata("design:type", String)
], ToolMaintenance.prototype, "scheduledDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'completed_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], ToolMaintenance.prototype, "completedDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'cost', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], ToolMaintenance.prototype, "cost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'performed_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ToolMaintenance.prototype, "performedBy", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ToolMaintenance.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ToolMaintenance.prototype, "updatedAt", void 0);
exports.ToolMaintenance = ToolMaintenance = __decorate([
    (0, typeorm_1.Entity)({ name: 'tool_maintenance', schema: 'assets' })
], ToolMaintenance);
