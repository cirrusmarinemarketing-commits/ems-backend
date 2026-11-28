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
exports.JobPart = void 0;
const typeorm_1 = require("typeorm");
// Maps to operations.job_parts in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let JobPart = class JobPart {
    // [One user column per person link] issued_by_team_member_id was
    // dropped -- JobPartService.issue()/return() always resolved it from
    // the SAME authenticated caller as issuedBy (TeamMemberService.
    // findByUserId(user.id).id === user.id post-core.users-merge), so it
    // never actually carried information issuedBy didn't already have; see
    // PROGRESS_LOG.md v30. Kept as a computed alias of issuedBy so the JSON
    // response shape is unchanged.
    get issuedByTeamMemberId() {
        return this.issuedBy;
    }
    toJSON() {
        return {
            id: this.id,
            workOrderId: this.workOrderId,
            technicianReportId: this.technicianReportId,
            workSessionId: this.workSessionId,
            itemId: this.itemId,
            partName: this.partName,
            partNo: this.partNo,
            unit: this.unit,
            source: this.source,
            status: this.status,
            quantityPlanned: this.quantityPlanned,
            quantityRequested: this.quantityRequested,
            quantityIssued: this.quantityIssued,
            quantityUsed: this.quantityUsed,
            quantityReturned: this.quantityReturned,
            unitCost: this.unitCost,
            unitSellPrice: this.unitSellPrice,
            totalCost: this.totalCost,
            totalCustomerPrice: this.totalCustomerPrice,
            requestedBy: this.requestedBy,
            issuedBy: this.issuedBy,
            issuedByTeamMemberId: this.issuedByTeamMemberId,
            warehouseId: this.warehouseId,
            requestedAt: this.requestedAt,
            issuedAt: this.issuedAt,
            usedAt: this.usedAt,
            returnedAt: this.returnedAt,
            notes: this.notes,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
            createdBy: this.createdBy,
        };
    }
};
exports.JobPart = JobPart;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], JobPart.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'work_order_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], JobPart.prototype, "workOrderId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'technician_report_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], JobPart.prototype, "technicianReportId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'work_session_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], JobPart.prototype, "workSessionId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'item_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], JobPart.prototype, "itemId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'part_name', type: 'text' }),
    __metadata("design:type", String)
], JobPart.prototype, "partName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'part_no', type: 'text', nullable: true }),
    __metadata("design:type", String)
], JobPart.prototype, "partNo", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit', type: 'text' }),
    __metadata("design:type", String)
], JobPart.prototype, "unit", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'source', type: 'varchar' }),
    __metadata("design:type", String)
], JobPart.prototype, "source", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], JobPart.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity_planned', type: 'numeric', precision: 12, scale: 3, nullable: true }),
    __metadata("design:type", String)
], JobPart.prototype, "quantityPlanned", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity_requested', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], JobPart.prototype, "quantityRequested", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity_issued', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], JobPart.prototype, "quantityIssued", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity_used', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], JobPart.prototype, "quantityUsed", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity_returned', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], JobPart.prototype, "quantityReturned", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_cost', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], JobPart.prototype, "unitCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_sell_price', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], JobPart.prototype, "unitSellPrice", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total_cost', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], JobPart.prototype, "totalCost", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total_customer_price', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], JobPart.prototype, "totalCustomerPrice", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'requested_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], JobPart.prototype, "requestedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'issued_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], JobPart.prototype, "issuedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'warehouse_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], JobPart.prototype, "warehouseId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'requested_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], JobPart.prototype, "requestedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'issued_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], JobPart.prototype, "issuedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'used_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], JobPart.prototype, "usedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'returned_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], JobPart.prototype, "returnedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], JobPart.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], JobPart.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], JobPart.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], JobPart.prototype, "createdBy", void 0);
exports.JobPart = JobPart = __decorate([
    (0, typeorm_1.Entity)({ name: 'job_parts', schema: 'operations' })
], JobPart);
