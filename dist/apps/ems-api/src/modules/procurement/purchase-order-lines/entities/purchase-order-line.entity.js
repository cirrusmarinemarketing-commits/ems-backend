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
exports.PurchaseOrderLine = void 0;
const typeorm_1 = require("typeorm");
// Maps to procurement.purchase_order_lines in database/schema.sql. total is
// GENERATED ALWAYS AS (quantity * unit_price) STORED. quantity_received for
// a stock line (item_id set) is now raised only by the DB itself, when a
// purchase receipt (inventory.purchase_receipts) naming this line via
// po_line_id is completed -- procurement.guard_po_line_receiving (BEFORE
// UPDATE/DELETE) rejects any other direct write to it. Application code no
// longer changes this column at all -- see
// purchase-order-lines.service.ts's receive() method, now a permanent
// rejection pointing callers at the receipt flow instead.
let PurchaseOrderLine = class PurchaseOrderLine {
};
exports.PurchaseOrderLine = PurchaseOrderLine;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], PurchaseOrderLine.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'purchase_order_id', type: 'uuid' }),
    __metadata("design:type", String)
], PurchaseOrderLine.prototype, "purchaseOrderId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'item_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], PurchaseOrderLine.prototype, "itemId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text' }),
    __metadata("design:type", String)
], PurchaseOrderLine.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], PurchaseOrderLine.prototype, "quantity", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], PurchaseOrderLine.prototype, "unitPrice", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], PurchaseOrderLine.prototype, "total", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity_received', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], PurchaseOrderLine.prototype, "quantityReceived", void 0);
exports.PurchaseOrderLine = PurchaseOrderLine = __decorate([
    (0, typeorm_1.Entity)({ name: 'purchase_order_lines', schema: 'procurement' })
], PurchaseOrderLine);
