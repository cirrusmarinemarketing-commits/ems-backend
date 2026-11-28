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
exports.Organization = void 0;
const typeorm_1 = require("typeorm");
// Maps to core.organization in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let Organization = class Organization {
};
exports.Organization = Organization;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Organization.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'legal_name', type: 'text' }),
    __metadata("design:type", String)
], Organization.prototype, "legalName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'display_name', type: 'text' }),
    __metadata("design:type", String)
], Organization.prototype, "displayName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'tagline', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "tagline", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'industry', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "industry", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'tax_id', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "taxId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'currency', type: 'varchar', length: 3 }),
    __metadata("design:type", String)
], Organization.prototype, "currency", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'timezone', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "timezone", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'date_format', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "dateFormat", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'fiscal_year_start', type: 'date', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "fiscalYearStart", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'logo_url', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "logoUrl", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'address', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "address", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'city', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "city", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'state', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "state", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'postal_code', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "postalCode", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'country', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "country", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'phone', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "phone", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'email', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "email", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'website', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "website", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'payment_terms', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Organization.prototype, "paymentTerms", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'singleton', type: 'boolean' }),
    __metadata("design:type", Boolean)
], Organization.prototype, "singleton", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Organization.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Organization.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], Organization.prototype, "createdBy", void 0);
exports.Organization = Organization = __decorate([
    (0, typeorm_1.Entity)({ name: 'organization', schema: 'core' })
], Organization);
