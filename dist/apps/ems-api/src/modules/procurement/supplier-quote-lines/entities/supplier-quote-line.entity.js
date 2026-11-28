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
exports.SupplierQuoteLine = void 0;
const typeorm_1 = require("typeorm");
// Maps to procurement.supplier_quote_lines in database/schema.sql. No child
// created_by/updated_at -- scoped through supplier_quote_id. total is a
// GENERATED ALWAYS AS (quantity * unit_price) STORED column; every write
// here re-fires procurement.supplier_quote_lines_after_change, keeping the
// parent supplier_quotes.subtotal correct (see supplier-quotes module).
let SupplierQuoteLine = class SupplierQuoteLine {
};
exports.SupplierQuoteLine = SupplierQuoteLine;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], SupplierQuoteLine.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'supplier_quote_id', type: 'uuid' }),
    __metadata("design:type", String)
], SupplierQuoteLine.prototype, "supplierQuoteId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quote_request_line_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], SupplierQuoteLine.prototype, "quoteRequestLineId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text' }),
    __metadata("design:type", String)
], SupplierQuoteLine.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], SupplierQuoteLine.prototype, "quantity", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit', type: 'text' }),
    __metadata("design:type", String)
], SupplierQuoteLine.prototype, "unit", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], SupplierQuoteLine.prototype, "unitPrice", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], SupplierQuoteLine.prototype, "total", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], SupplierQuoteLine.prototype, "notes", void 0);
exports.SupplierQuoteLine = SupplierQuoteLine = __decorate([
    (0, typeorm_1.Entity)({ name: 'supplier_quote_lines', schema: 'procurement' })
], SupplierQuoteLine);
