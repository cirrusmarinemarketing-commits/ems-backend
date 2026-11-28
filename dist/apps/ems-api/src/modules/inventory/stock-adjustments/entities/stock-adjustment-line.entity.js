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
exports.StockAdjustmentLine = void 0;
const typeorm_1 = require("typeorm");
// claude_prompt.txt ("Round 11: Stock adjustments"), Task 1: maps to
// inventory.stock_adjustment_lines. Each line names a lot and a part in
// that lot and a quantity to remove -- unlike requisition_lines, there is
// no unit_price_snapshot column (not ordered, and not needed: an
// adjustment moves no money, only stock). Inserting a row here triggers
// a single-lot availability check and reservation at the database level
// (trg_stock_adjustment_lines_reserve) -- not duplicated in application
// code.
let StockAdjustmentLine = class StockAdjustmentLine {
};
exports.StockAdjustmentLine = StockAdjustmentLine;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], StockAdjustmentLine.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'adjustment_id', type: 'uuid' }),
    __metadata("design:type", String)
], StockAdjustmentLine.prototype, "adjustmentId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'lot_id', type: 'uuid' }),
    __metadata("design:type", String)
], StockAdjustmentLine.prototype, "lotId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'part_id', type: 'uuid' }),
    __metadata("design:type", String)
], StockAdjustmentLine.prototype, "partId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], StockAdjustmentLine.prototype, "quantity", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], StockAdjustmentLine.prototype, "createdAt", void 0);
exports.StockAdjustmentLine = StockAdjustmentLine = __decorate([
    (0, typeorm_1.Entity)({ name: 'stock_adjustment_lines', schema: 'inventory' })
], StockAdjustmentLine);
