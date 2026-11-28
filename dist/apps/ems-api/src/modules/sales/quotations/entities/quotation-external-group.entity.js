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
exports.QuotationExternalGroup = exports.ExternalSourceType = void 0;
const typeorm_1 = require("typeorm");
// Matches sales.external_source_type live (pg_enum, 2026-10-08): import,
// local_supplier, local_purchase.
var ExternalSourceType;
(function (ExternalSourceType) {
    ExternalSourceType["IMPORT"] = "import";
    ExternalSourceType["LOCAL_SUPPLIER"] = "local_supplier";
    ExternalSourceType["LOCAL_PURCHASE"] = "local_purchase";
})(ExternalSourceType || (exports.ExternalSourceType = ExternalSourceType = {}));
// New this round (V19 vs V18): no entity existed at all for
// sales.quotation_external_groups before -- mapped column-by-column against
// the live V19 catalog (2026-10-08). `brand` is new in V19 itself (absent
// from schema_dump_18.sql, present in schema_dump_19.sql and live). FKs:
// quotation_id -> sales.quotations(id) ON DELETE CASCADE, purchase_order_id
// -> procurement.purchase_orders(id) ON DELETE SET NULL (nullable).
let QuotationExternalGroup = class QuotationExternalGroup {
};
exports.QuotationExternalGroup = QuotationExternalGroup;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quotation_id', type: 'uuid' }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "quotationId", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'source_type',
        type: 'enum',
        enum: ExternalSourceType,
        enumName: 'external_source_type',
        default: ExternalSourceType.IMPORT,
    }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "sourceType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'source_name', type: 'text' }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "sourceName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'country', type: 'text', default: '' }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "country", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'currency', type: 'char', length: 3, default: 'THB' }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "currency", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'exchange_rate', type: 'numeric', precision: 18, scale: 8, default: 1 }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "exchangeRate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'actual_exchange_rate', type: 'numeric', precision: 18, scale: 8, nullable: true }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "actualExchangeRate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'shipping_cost', type: 'numeric', precision: 14, scale: 2, default: 0 }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "shippingCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'import_tax', type: 'numeric', precision: 14, scale: 2, default: 0 }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "importTax", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'estimated_delivery', type: 'text', default: '' }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "estimatedDelivery", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'warranty', type: 'text', default: '' }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "warranty", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'installation_included', type: 'boolean', default: false }),
    __metadata("design:type", Boolean)
], QuotationExternalGroup.prototype, "installationIncluded", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'contains_stock_items', type: 'boolean', default: false }),
    __metadata("design:type", Boolean)
], QuotationExternalGroup.prototype, "containsStockItems", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'purchase_order_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "purchaseOrderId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'po_number_snapshot', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "poNumberSnapshot", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'shipment_ref', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "shipmentRef", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'sort_order', type: 'int', default: 0 }),
    __metadata("design:type", Number)
], QuotationExternalGroup.prototype, "sortOrder", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], QuotationExternalGroup.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], QuotationExternalGroup.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'exchange_rate_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "exchangeRateDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'brand', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "brand", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'location', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuotationExternalGroup.prototype, "location", void 0);
exports.QuotationExternalGroup = QuotationExternalGroup = __decorate([
    (0, typeorm_1.Entity)({ name: 'quotation_external_groups', schema: 'sales' })
], QuotationExternalGroup);
