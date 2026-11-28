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
exports.StockAdjustment = exports.AdjustmentStatus = void 0;
const typeorm_1 = require("typeorm");
const requisition_entity_1 = require("../../requisitions/entities/requisition.entity");
// Re-exported under this entity's own name, same convention as
// sale.entity.ts's SaleStatus / return.entity.ts's ReturnStatus -- same
// underlying inventory.request_status enum/DB type, not a second one.
exports.AdjustmentStatus = requisition_entity_1.RequisitionStatus;
// claude_prompt.txt ("Round 11: Stock adjustments"), Task 1: maps to
// inventory.stock_adjustments (1788541000000-InventoryStockAdjustments).
// Same header shape as Requisition (status, created by and time, expiry,
// evidence image, reviewed_by/reviewed_at), plus `reason` (required),
// which requisitions don't have.
let StockAdjustment = class StockAdjustment {
};
exports.StockAdjustment = StockAdjustment;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], StockAdjustment.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], StockAdjustment.prototype, "createdBy", void 0);
__decorate([
    (0, typeorm_1.Column)({
        type: 'enum',
        enum: requisition_entity_1.RequisitionStatus,
        enumName: 'request_status',
    }),
    __metadata("design:type", String)
], StockAdjustment.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reviewed_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], StockAdjustment.prototype, "reviewedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reviewed_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], StockAdjustment.prototype, "reviewedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reason', type: 'text' }),
    __metadata("design:type", String)
], StockAdjustment.prototype, "reason", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'evidence_image_path', type: 'text', nullable: true }),
    __metadata("design:type", String)
], StockAdjustment.prototype, "evidenceImagePath", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], StockAdjustment.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'expires_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], StockAdjustment.prototype, "expiresAt", void 0);
exports.StockAdjustment = StockAdjustment = __decorate([
    (0, typeorm_1.Entity)({ name: 'stock_adjustments', schema: 'inventory' })
], StockAdjustment);
