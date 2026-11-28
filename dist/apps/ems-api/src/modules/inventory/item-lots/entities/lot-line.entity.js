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
exports.LotLine = void 0;
const typeorm_1 = require("typeorm");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: maps to the Round 1 inventory.lot_lines -- "One lot
// can contain many parts (many lines)." sellingPriceSnapshot is the
// "selling price per unit at the time of receiving (historical record)"
// -- never changes after insert, independent of inventory.items.unit_price
// (the live master price) changing later. Inserting a row here triggers
// an immediate stock_ledger 'receipt' row at the database level
// (trg_lot_lines_post_ledger) -- not duplicated in application code.
let LotLine = class LotLine {
};
exports.LotLine = LotLine;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], LotLine.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'lot_id', type: 'uuid' }),
    __metadata("design:type", String)
], LotLine.prototype, "lotId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'part_id', type: 'uuid' }),
    __metadata("design:type", String)
], LotLine.prototype, "partId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], LotLine.prototype, "quantity", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'cost_per_unit', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], LotLine.prototype, "costPerUnit", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'selling_price_snapshot', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], LotLine.prototype, "sellingPriceSnapshot", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], LotLine.prototype, "createdAt", void 0);
exports.LotLine = LotLine = __decorate([
    (0, typeorm_1.Entity)({ name: 'lot_lines', schema: 'inventory' })
], LotLine);
