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
exports.DocTemplate = void 0;
const typeorm_1 = require("typeorm");
// Maps to documents.doc_templates in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let DocTemplate = class DocTemplate {
};
exports.DocTemplate = DocTemplate;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], DocTemplate.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'name', type: 'text' }),
    __metadata("design:type", String)
], DocTemplate.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'category', type: 'text' }),
    __metadata("design:type", String)
], DocTemplate.prototype, "category", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text', nullable: true }),
    __metadata("design:type", String)
], DocTemplate.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'content', type: 'text' }),
    __metadata("design:type", String)
], DocTemplate.prototype, "content", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'variables', type: 'jsonb' }),
    __metadata("design:type", Object)
], DocTemplate.prototype, "variables", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'usage_count', type: 'int' }),
    __metadata("design:type", Number)
], DocTemplate.prototype, "usageCount", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], DocTemplate.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], DocTemplate.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], DocTemplate.prototype, "createdBy", void 0);
exports.DocTemplate = DocTemplate = __decorate([
    (0, typeorm_1.Entity)({ name: 'doc_templates', schema: 'documents' })
], DocTemplate);
