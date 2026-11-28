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
exports.Sale = exports.SaleStatus = void 0;
const typeorm_1 = require("typeorm");
const requisition_entity_1 = require("../../requisitions/entities/requisition.entity");
// Re-exported under this entity's own name for readability at call
// sites (sales.service.ts etc.) -- same underlying enum/DB type as
// Requisition/Return, not a second definition.
exports.SaleStatus = requisition_entity_1.RequisitionStatus;
// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 2: maps to the Round 1 inventory.sales. Same
// request_status enum as Requisition/Return. customerName/vesselName are
// exactly what the Round 1 schema already stores -- vesselName nullable
// (the "customer has no vessel" default is a frontend concern, out of
// scope here; a null/omitted value at the API level already means
// exactly that).
let Sale = class Sale {
};
exports.Sale = Sale;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Sale.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], Sale.prototype, "createdBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'customer_name', type: 'text' }),
    __metadata("design:type", String)
], Sale.prototype, "customerName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'vessel_name', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Sale.prototype, "vesselName", void 0);
__decorate([
    (0, typeorm_1.Column)({
        type: 'enum',
        enum: requisition_entity_1.RequisitionStatus,
        enumName: 'request_status',
    }),
    __metadata("design:type", String)
], Sale.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reviewed_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Sale.prototype, "reviewedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reviewed_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], Sale.prototype, "reviewedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'evidence_image_path', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Sale.prototype, "evidenceImagePath", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Sale.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'expires_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Sale.prototype, "expiresAt", void 0);
exports.Sale = Sale = __decorate([
    (0, typeorm_1.Entity)({ name: 'sales', schema: 'inventory' })
], Sale);
