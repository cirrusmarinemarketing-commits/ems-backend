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
exports.SharedDocument = void 0;
const typeorm_1 = require("typeorm");
// Maps to documents.shared_documents in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let SharedDocument = class SharedDocument {
};
exports.SharedDocument = SharedDocument;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], SharedDocument.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'title', type: 'text' }),
    __metadata("design:type", String)
], SharedDocument.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'editor_doc_id', type: 'text' }),
    __metadata("design:type", String)
], SharedDocument.prototype, "editorDocId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'entity_type', type: 'varchar', nullable: true }),
    __metadata("design:type", String)
], SharedDocument.prototype, "entityType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'entity_id', type: 'text', nullable: true }),
    __metadata("design:type", String)
], SharedDocument.prototype, "entityId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'entity_title', type: 'text', nullable: true }),
    __metadata("design:type", String)
], SharedDocument.prototype, "entityTitle", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'last_edited_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], SharedDocument.prototype, "lastEditedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'last_edited_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], SharedDocument.prototype, "lastEditedAt", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], SharedDocument.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], SharedDocument.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], SharedDocument.prototype, "createdBy", void 0);
exports.SharedDocument = SharedDocument = __decorate([
    (0, typeorm_1.Entity)({ name: 'shared_documents', schema: 'documents' })
], SharedDocument);
