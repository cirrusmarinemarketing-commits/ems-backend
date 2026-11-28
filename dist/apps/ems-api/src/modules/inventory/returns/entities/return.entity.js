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
exports.Return = exports.ReturnStatus = void 0;
const typeorm_1 = require("typeorm");
// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 1: maps to the Round 1 inventory.returns
// (1788538000000-InventoryRedesignRequests). Same request_status enum as
// Requisition/Sale (pending/approved/rejected/expired, no 'cancelled'
// value at all). Return requests never reserve stock, so there is no
// reservation-release concern on this one -- only requisitions/sales.
const requisition_entity_1 = require("../../requisitions/entities/requisition.entity");
// Re-exported under this entity's own name for readability at call
// sites (returns.service.ts etc.) -- same underlying enum/DB type as
// Requisition/Sale, not a second definition.
exports.ReturnStatus = requisition_entity_1.RequisitionStatus;
let Return = class Return {
};
exports.Return = Return;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Return.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'returned_by', type: 'uuid' }),
    __metadata("design:type", String)
], Return.prototype, "returnedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({
        type: 'enum',
        enum: requisition_entity_1.RequisitionStatus,
        enumName: 'request_status',
    }),
    __metadata("design:type", String)
], Return.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reviewed_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Return.prototype, "reviewedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reviewed_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], Return.prototype, "reviewedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'evidence_image_path', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Return.prototype, "evidenceImagePath", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Return.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'expires_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Return.prototype, "expiresAt", void 0);
exports.Return = Return = __decorate([
    (0, typeorm_1.Entity)({ name: 'returns', schema: 'inventory' })
], Return);
