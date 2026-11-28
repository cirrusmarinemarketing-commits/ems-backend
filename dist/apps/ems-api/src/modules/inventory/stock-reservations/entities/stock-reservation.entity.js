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
exports.StockReservation = exports.StockReservationStatus = exports.StockReservationSourceType = void 0;
const typeorm_1 = require("typeorm");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: maps to the Round 1 inventory.stock_reservations
// (1788538000000-InventoryRedesignRequests) -- a different table from the
// one this entity previously mapped to (that one had itemId/warehouseId/
// a 'work_order' reference type, for job-parts' own reservation workflow;
// the new one only has two source types, requisition and sale -- see
// inventory_new.md for what this means for job-parts).
//
// Lifecycle is now fully automatic at the database level: FIFO-picked and
// inserted by inventory.fifo_reserve() when a requisition_line/sale_line
// is created, flipped to 'consumed'/'released' by the requisition/sale
// approval triggers. No create/release/consume endpoint exists any more
// -- this module is read-only.
var StockReservationSourceType;
(function (StockReservationSourceType) {
    StockReservationSourceType["REQUISITION"] = "requisition";
    StockReservationSourceType["SALE"] = "sale";
})(StockReservationSourceType || (exports.StockReservationSourceType = StockReservationSourceType = {}));
var StockReservationStatus;
(function (StockReservationStatus) {
    StockReservationStatus["ACTIVE"] = "active";
    StockReservationStatus["RELEASED"] = "released";
    StockReservationStatus["CONSUMED"] = "consumed";
})(StockReservationStatus || (exports.StockReservationStatus = StockReservationStatus = {}));
let StockReservation = class StockReservation {
};
exports.StockReservation = StockReservation;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], StockReservation.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'source_type',
        type: 'enum',
        enum: StockReservationSourceType,
        enumName: 'reservation_source_type',
    }),
    __metadata("design:type", String)
], StockReservation.prototype, "sourceType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'source_line_id', type: 'uuid' }),
    __metadata("design:type", String)
], StockReservation.prototype, "sourceLineId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'part_id', type: 'uuid' }),
    __metadata("design:type", String)
], StockReservation.prototype, "partId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'lot_id', type: 'uuid' }),
    __metadata("design:type", String)
], StockReservation.prototype, "lotId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], StockReservation.prototype, "quantity", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'status',
        type: 'enum',
        enum: StockReservationStatus,
        enumName: 'reservation_status',
    }),
    __metadata("design:type", String)
], StockReservation.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], StockReservation.prototype, "createdAt", void 0);
exports.StockReservation = StockReservation = __decorate([
    (0, typeorm_1.Entity)({ schema: 'inventory', name: 'stock_reservations' })
], StockReservation);
