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
exports.QuotationExternalPart = void 0;
const typeorm_1 = require("typeorm");
// New this round: no entity existed at all for
// sales.quotation_external_parts before -- mapped column-by-column against
// the live V19 catalog (2026-10-08). FK: group_id ->
// sales.quotation_external_groups(id) ON DELETE CASCADE. price_before_vat/
// vat_rate/vat_amount are nullable live, despite the reference app
// (quotations/backend, services/saveQuotation.js) always computing and
// writing a value for all three on every insert.
let QuotationExternalPart = class QuotationExternalPart {
};
exports.QuotationExternalPart = QuotationExternalPart;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'group_id', type: 'uuid' }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "groupId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'part_name', type: 'text' }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "partName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'qty', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "qty", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit', type: 'text', default: '' }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "unit", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_cost', type: 'numeric', precision: 14, scale: 2, default: 0 }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "unitCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_cost_thb', type: 'numeric', precision: 14, scale: 2, default: 0 }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "unitCostThb", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'markup_percent', type: 'numeric', precision: 8, scale: 2, default: 54 }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "markupPercent", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2, default: 0 }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "unitPrice", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_weight', type: 'numeric', precision: 12, scale: 3, default: 0 }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "unitWeight", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'has_stock_portion', type: 'boolean', default: false }),
    __metadata("design:type", Boolean)
], QuotationExternalPart.prototype, "hasStockPortion", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'stock_qty', type: 'numeric', precision: 12, scale: 3, default: 0 }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "stockQty", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'sort_order', type: 'int', default: 0 }),
    __metadata("design:type", Number)
], QuotationExternalPart.prototype, "sortOrder", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], QuotationExternalPart.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], QuotationExternalPart.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'price_before_vat', type: 'numeric', nullable: true }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "priceBeforeVat", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'vat_rate', type: 'numeric', nullable: true }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "vatRate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'vat_amount', type: 'numeric', nullable: true }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "vatAmount", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'location', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "location", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'import_tax_percent', type: 'numeric', precision: 6, scale: 2, nullable: true }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "importTaxPercent", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'import_tax_amount', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], QuotationExternalPart.prototype, "importTaxAmount", void 0);
exports.QuotationExternalPart = QuotationExternalPart = __decorate([
    (0, typeorm_1.Entity)({ name: 'quotation_external_parts', schema: 'sales' })
], QuotationExternalPart);
