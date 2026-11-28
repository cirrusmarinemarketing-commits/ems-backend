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
exports.QuotationLine = exports.QuotationLineType = void 0;
const typeorm_1 = require("typeorm");
// Matches sales.quotation_line_type live (pg_enum, 2026-10-08): stock,
// external, shipping, import_tax, ctl, other.
var QuotationLineType;
(function (QuotationLineType) {
    QuotationLineType["STOCK"] = "stock";
    QuotationLineType["EXTERNAL"] = "external";
    QuotationLineType["SHIPPING"] = "shipping";
    QuotationLineType["IMPORT_TAX"] = "import_tax";
    QuotationLineType["CTL"] = "ctl";
    QuotationLineType["OTHER"] = "other";
})(QuotationLineType || (exports.QuotationLineType = QuotationLineType = {}));
// Maps to sales.quotation_lines, re-verified column-by-column against the
// live V19 catalog (2026-10-08) -- previously only 8 of the real 24 columns
// were mapped here, silently unable to represent a stock/external/CTL line
// distinction, VAT-inclusion, or any group/part linkage. `total` really is
// `GENERATED ALWAYS AS (quantity * unit_price) STORED` (confirmed via
// information_schema.columns.is_generated), so it's read-only here
// (insert: false, update: false); every write re-fires
// sales.quotation_lines_after_change, but that trigger only ever does
// `quotations.subtotal = quotations.parts_subtotal` on the parent row -- it
// does NOT derive parts_subtotal (or anything else) from these line rows, so
// whoever inserts lines must also set the parent's parts_subtotal itself
// (see the reference app, quotations/backend, services/saveQuotation.js).
let QuotationLine = class QuotationLine {
};
exports.QuotationLine = QuotationLine;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], QuotationLine.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quotation_id', type: 'uuid' }),
    __metadata("design:type", String)
], QuotationLine.prototype, "quotationId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'item_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], QuotationLine.prototype, "itemId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text' }),
    __metadata("design:type", String)
], QuotationLine.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], QuotationLine.prototype, "quantity", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], QuotationLine.prototype, "unitPrice", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total', type: 'numeric', precision: 14, scale: 2, nullable: true, insert: false, update: false }),
    __metadata("design:type", String)
], QuotationLine.prototype, "total", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'sort_order', type: 'int' }),
    __metadata("design:type", Number)
], QuotationLine.prototype, "sortOrder", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], QuotationLine.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], QuotationLine.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'line_type', type: 'enum', enum: QuotationLineType, enumName: 'quotation_line_type', default: QuotationLineType.STOCK }),
    __metadata("design:type", String)
], QuotationLine.prototype, "lineType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuotationLine.prototype, "unit", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'brand', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuotationLine.prototype, "brand", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'part_no', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuotationLine.prototype, "partNo", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_cost', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], QuotationLine.prototype, "unitCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_cost_foreign', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], QuotationLine.prototype, "unitCostForeign", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'currency', type: 'char', length: 3, nullable: true }),
    __metadata("design:type", String)
], QuotationLine.prototype, "currency", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'exchange_rate', type: 'numeric', precision: 18, scale: 8, nullable: true }),
    __metadata("design:type", String)
], QuotationLine.prototype, "exchangeRate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'markup_percent', type: 'numeric', precision: 8, scale: 2, nullable: true }),
    __metadata("design:type", String)
], QuotationLine.prototype, "markupPercent", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'external_group_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], QuotationLine.prototype, "externalGroupId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'external_part_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], QuotationLine.prototype, "externalPartId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'ctl_key', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuotationLine.prototype, "ctlKey", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'line_notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuotationLine.prototype, "lineNotes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'price_includes_vat', type: 'boolean', default: true }),
    __metadata("design:type", Boolean)
], QuotationLine.prototype, "priceIncludesVat", void 0);
exports.QuotationLine = QuotationLine = __decorate([
    (0, typeorm_1.Entity)({ name: 'quotation_lines', schema: 'sales' })
], QuotationLine);
