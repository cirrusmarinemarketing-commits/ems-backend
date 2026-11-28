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
exports.StockLedger = exports.LedgerSourceType = exports.LedgerMovementType = void 0;
const typeorm_1 = require("typeorm");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: maps to the Round 1 inventory.stock_ledger
// (1788537000000-InventoryRedesignStockLedger) -- insert-only, enforced at
// the database level by that migration's own trigger, not here. No
// warehouse_id/location_id (single-location design); lot_id is always
// present (every movement this design produces -- receipt, requisition,
// return, sale -- always has a specific lot behind it, picked by FIFO at
// request time). Replaces the old StockMovement entity (stock-movements
// module, removed -- its table no longer exists).
var LedgerMovementType;
(function (LedgerMovementType) {
    LedgerMovementType["RECEIPT"] = "receipt";
    LedgerMovementType["REQUISITION"] = "requisition";
    LedgerMovementType["RETURN"] = "return";
    LedgerMovementType["SALE"] = "sale";
})(LedgerMovementType || (exports.LedgerMovementType = LedgerMovementType = {}));
var LedgerSourceType;
(function (LedgerSourceType) {
    LedgerSourceType["LOT"] = "lot";
    LedgerSourceType["REQUISITION"] = "requisition";
    LedgerSourceType["RETURN"] = "return";
    LedgerSourceType["SALE"] = "sale";
})(LedgerSourceType || (exports.LedgerSourceType = LedgerSourceType = {}));
let StockLedger = class StockLedger {
};
exports.StockLedger = StockLedger;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], StockLedger.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'part_id', type: 'uuid' }),
    __metadata("design:type", String)
], StockLedger.prototype, "partId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'lot_id', type: 'uuid' }),
    __metadata("design:type", String)
], StockLedger.prototype, "lotId", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'movement_type',
        type: 'enum',
        enum: LedgerMovementType,
        enumName: 'ledger_movement_type',
    }),
    __metadata("design:type", String)
], StockLedger.prototype, "movementType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], StockLedger.prototype, "quantity", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'source_document_type',
        type: 'enum',
        enum: LedgerSourceType,
        enumName: 'ledger_source_type',
    }),
    __metadata("design:type", String)
], StockLedger.prototype, "sourceDocumentType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'source_document_id', type: 'uuid' }),
    __metadata("design:type", String)
], StockLedger.prototype, "sourceDocumentId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'source_document_line_id', type: 'uuid' }),
    __metadata("design:type", String)
], StockLedger.prototype, "sourceDocumentLineId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'actor', type: 'uuid' }),
    __metadata("design:type", String)
], StockLedger.prototype, "actor", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], StockLedger.prototype, "createdAt", void 0);
exports.StockLedger = StockLedger = __decorate([
    (0, typeorm_1.Entity)({ name: 'stock_ledger', schema: 'inventory' })
], StockLedger);
