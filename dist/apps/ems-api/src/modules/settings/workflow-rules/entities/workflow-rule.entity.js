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
exports.WorkflowRule = void 0;
const typeorm_1 = require("typeorm");
// Maps to automation.workflow_rules in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let WorkflowRule = class WorkflowRule {
};
exports.WorkflowRule = WorkflowRule;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], WorkflowRule.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'name', type: 'text' }),
    __metadata("design:type", String)
], WorkflowRule.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'is_enabled', type: 'boolean' }),
    __metadata("design:type", Boolean)
], WorkflowRule.prototype, "isEnabled", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'trigger_event', type: 'varchar' }),
    __metadata("design:type", String)
], WorkflowRule.prototype, "triggerEvent", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'entity_type', type: 'varchar' }),
    __metadata("design:type", String)
], WorkflowRule.prototype, "entityType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'keyword_filter', type: 'text', nullable: true }),
    __metadata("design:type", String)
], WorkflowRule.prototype, "keywordFilter", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'action_type', type: 'varchar' }),
    __metadata("design:type", String)
], WorkflowRule.prototype, "actionType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'action_payload', type: 'jsonb' }),
    __metadata("design:type", Object)
], WorkflowRule.prototype, "actionPayload", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkflowRule.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkflowRule.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], WorkflowRule.prototype, "createdBy", void 0);
exports.WorkflowRule = WorkflowRule = __decorate([
    (0, typeorm_1.Entity)({ name: 'workflow_rules', schema: 'automation' })
], WorkflowRule);
