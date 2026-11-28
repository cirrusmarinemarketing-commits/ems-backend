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
exports.Quotation = void 0;
const typeorm_1 = require("typeorm");
let Quotation = class Quotation {
};
exports.Quotation = Quotation;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Quotation.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'number', type: 'text' }),
    __metadata("design:type", String)
], Quotation.prototype, "number", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'client_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "clientId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'issue_date', type: 'date' }),
    __metadata("design:type", String)
], Quotation.prototype, "issueDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'valid_until', type: 'date', nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "validUntil", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], Quotation.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'subtotal', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], Quotation.prototype, "subtotal", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'discount_type', type: 'varchar', nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "discountType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'discount_value', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "discountValue", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'tax_rate', type: 'numeric', precision: 5, scale: 2, nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "taxRate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'discount_amount', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "discountAmount", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'tax_amount', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "taxAmount", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "total", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'currency', type: 'char', length: 3 }),
    __metadata("design:type", String)
], Quotation.prototype, "currency", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'terms', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "terms", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'converted_to_invoice_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "convertedToInvoiceId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'project_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'vessel_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "vesselId", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Quotation.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Quotation.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], Quotation.prototype, "createdBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'external_groups', type: 'jsonb', default: () => "'[]'::jsonb" }),
    __metadata("design:type", Array)
], Quotation.prototype, "externalGroups", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'ctl_items', type: 'jsonb', default: () => "'[]'::jsonb" }),
    __metadata("design:type", Array)
], Quotation.prototype, "ctlItems", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'parts_subtotal', type: 'numeric', precision: 14, scale: 2, default: 0 }),
    __metadata("design:type", String)
], Quotation.prototype, "partsSubtotal", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'shipping_total', type: 'numeric', precision: 14, scale: 2, default: 0 }),
    __metadata("design:type", String)
], Quotation.prototype, "shippingTotal", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'import_tax_total', type: 'numeric', precision: 14, scale: 2, default: 0 }),
    __metadata("design:type", String)
], Quotation.prototype, "importTaxTotal", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'ctl_total', type: 'numeric', precision: 14, scale: 2, default: 0 }),
    __metadata("design:type", String)
], Quotation.prototype, "ctlTotal", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'sent_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], Quotation.prototype, "sentAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'accepted_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], Quotation.prototype, "acceptedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'location', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "location", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'company_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "companyId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'revised_from_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Quotation.prototype, "revisedFromId", void 0);
exports.Quotation = Quotation = __decorate([
    (0, typeorm_1.Entity)({ name: 'quotations', schema: 'sales' })
], Quotation);
