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
exports.SupplierQuote = void 0;
const typeorm_1 = require("typeorm");
// Maps to procurement.supplier_quotes in database/schema.sql. subtotal is
// trigger-maintained from supplier_quote_lines (never set directly);
// tax_amount/total are GENERATED ALWAYS STORED columns -- never included in
// a create/update payload (see dto files), Postgres rejects any explicit
// value for a generated column outright.
let SupplierQuote = class SupplierQuote {
};
exports.SupplierQuote = SupplierQuote;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], SupplierQuote.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quote_request_id', type: 'uuid' }),
    __metadata("design:type", String)
], SupplierQuote.prototype, "quoteRequestId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'supplier_id', type: 'uuid' }),
    __metadata("design:type", String)
], SupplierQuote.prototype, "supplierId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], SupplierQuote.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'submitted_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], SupplierQuote.prototype, "submittedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'valid_until', type: 'date', nullable: true }),
    __metadata("design:type", String)
], SupplierQuote.prototype, "validUntil", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'subtotal', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], SupplierQuote.prototype, "subtotal", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'tax_rate', type: 'numeric', precision: 5, scale: 2, nullable: true }),
    __metadata("design:type", String)
], SupplierQuote.prototype, "taxRate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'tax_amount', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], SupplierQuote.prototype, "taxAmount", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], SupplierQuote.prototype, "total", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'delivery_days', type: 'int', nullable: true }),
    __metadata("design:type", Number)
], SupplierQuote.prototype, "deliveryDays", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'payment_terms', type: 'text', nullable: true }),
    __metadata("design:type", String)
], SupplierQuote.prototype, "paymentTerms", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'rating', type: 'numeric', precision: 2, scale: 1, nullable: true }),
    __metadata("design:type", String)
], SupplierQuote.prototype, "rating", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'review_notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], SupplierQuote.prototype, "reviewNotes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], SupplierQuote.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], SupplierQuote.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], SupplierQuote.prototype, "createdBy", void 0);
exports.SupplierQuote = SupplierQuote = __decorate([
    (0, typeorm_1.Entity)({ name: 'supplier_quotes', schema: 'procurement' })
], SupplierQuote);
