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
exports.Requisition = exports.RequisitionStatus = void 0;
const typeorm_1 = require("typeorm");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: maps to the Round 1 inventory.requisitions
// (1788538000000-InventoryRedesignRequests) -- a much simpler lifecycle
// than before: no draft/submit/issue stages. A requisition is created
// directly as 'pending' (reserving stock by FIFO immediately, via the
// requisition_lines insert trigger) and is only ever approved, rejected,
// or expired -- "a request lives for 24 hours... approving after expiry
// must be impossible" (enforced at the database level by the Round 1
// approval trigger, not here) and "the requester cannot cancel it
// manually" (there is deliberately no 'cancelled' status value at all).
var RequisitionStatus;
(function (RequisitionStatus) {
    RequisitionStatus["PENDING"] = "pending";
    RequisitionStatus["APPROVED"] = "approved";
    RequisitionStatus["REJECTED"] = "rejected";
    RequisitionStatus["EXPIRED"] = "expired";
})(RequisitionStatus || (exports.RequisitionStatus = RequisitionStatus = {}));
let Requisition = class Requisition {
};
exports.Requisition = Requisition;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Requisition.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'requested_by', type: 'uuid' }),
    __metadata("design:type", String)
], Requisition.prototype, "requestedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({
        type: 'enum',
        enum: RequisitionStatus,
        enumName: 'request_status',
    }),
    __metadata("design:type", String)
], Requisition.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reviewed_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Requisition.prototype, "reviewedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reviewed_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], Requisition.prototype, "reviewedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'evidence_image_path', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Requisition.prototype, "evidenceImagePath", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Requisition.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'expires_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Requisition.prototype, "expiresAt", void 0);
exports.Requisition = Requisition = __decorate([
    (0, typeorm_1.Entity)({ name: 'requisitions', schema: 'inventory' })
], Requisition);
