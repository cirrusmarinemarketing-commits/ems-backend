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
exports.Client = void 0;
const typeorm_1 = require("typeorm");
// Maps to crm.clients in database/schema.sql.
// Status/pipeline_stage columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let Client = class Client {
};
exports.Client = Client;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Client.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'name', type: 'text' }),
    __metadata("design:type", String)
], Client.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'company_name', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "companyName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'email', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "email", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'phone', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "phone", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'address', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "address", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'city', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "city", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'country', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "country", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'website', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "website", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'industry', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "industry", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], Client.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'pipeline_stage', type: 'varchar' }),
    __metadata("design:type", String)
], Client.prototype, "pipelineStage", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'tags', type: 'text', array: true, nullable: true }),
    __metadata("design:type", Array)
], Client.prototype, "tags", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'assigned_to', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "assignedTo", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'deal_value', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "dealValue", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'last_contact_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "lastContactDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'next_follow_up_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "nextFollowUpDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'source', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "source", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Client.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Client.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Client.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], Client.prototype, "createdBy", void 0);
exports.Client = Client = __decorate([
    (0, typeorm_1.Entity)({ name: 'clients', schema: 'crm' })
], Client);
