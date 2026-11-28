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
exports.Certification = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.certifications in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let Certification = class Certification {
};
exports.Certification = Certification;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Certification.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'member_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Certification.prototype, "memberId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'cert_name', type: 'text' }),
    __metadata("design:type", String)
], Certification.prototype, "certName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'cert_number', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Certification.prototype, "certNumber", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'issuing_body', type: 'text' }),
    __metadata("design:type", String)
], Certification.prototype, "issuingBody", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'category', type: 'varchar' }),
    __metadata("design:type", String)
], Certification.prototype, "category", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'issue_date', type: 'date' }),
    __metadata("design:type", String)
], Certification.prototype, "issueDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'expiry_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], Certification.prototype, "expiryDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], Certification.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'document_url', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Certification.prototype, "documentUrl", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Certification.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Certification.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Certification.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], Certification.prototype, "createdBy", void 0);
exports.Certification = Certification = __decorate([
    (0, typeorm_1.Entity)({ name: 'certifications', schema: 'hr' })
], Certification);
