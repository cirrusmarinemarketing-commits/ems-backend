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
exports.Lot = void 0;
const typeorm_1 = require("typeorm");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: maps to the Round 1 inventory.lots
// (1788536000000-InventoryRedesignLotsAndReceiving) -- "1 receiving
// document = 1 lot. The PO number is used as the lot number." No status/
// approval column: "Receiving needs no approval, but the person who did
// it must be recorded" (receivedBy).
//
// claude_prompt.txt ("Round 10: Lots and suppliers"): lotNo is now
// system-generated (database DEFAULT, see
// 1788540000000-InventoryLotsAndSuppliers) -- never set by the
// application. poNumber/supplierId/updatedBy/updatedAt added; the old
// free-text supplier column is gone. supplierName/receiverName/
// editorName/remainingQuantity are not @Column -- never persisted, only
// ever filled in by ItemLotsService after a find (same convention
// requisition.entity.ts's own requestedByName already uses).
let Lot = class Lot {
};
exports.Lot = Lot;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Lot.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'lot_no', type: 'text' }),
    __metadata("design:type", String)
], Lot.prototype, "lotNo", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'po_number', type: 'text' }),
    __metadata("design:type", String)
], Lot.prototype, "poNumber", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'supplier_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Lot.prototype, "supplierId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'received_by', type: 'uuid' }),
    __metadata("design:type", String)
], Lot.prototype, "receivedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'received_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Lot.prototype, "receivedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'note', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Lot.prototype, "note", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'image_path', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Lot.prototype, "imagePath", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'updated_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Lot.prototype, "updatedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'updated_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], Lot.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Lot.prototype, "createdAt", void 0);
exports.Lot = Lot = __decorate([
    (0, typeorm_1.Entity)({ name: 'lots', schema: 'inventory' })
], Lot);
