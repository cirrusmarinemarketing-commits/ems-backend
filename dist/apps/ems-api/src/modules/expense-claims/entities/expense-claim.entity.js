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
exports.ExpenseClaim = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.expense_claims in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let ExpenseClaim = class ExpenseClaim {
};
exports.ExpenseClaim = ExpenseClaim;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'title', type: 'text' }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'date', type: 'date' }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "date", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'category', type: 'text' }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "category", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total_amount', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "totalAmount", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'currency', type: 'varchar', length: 3, nullable: true }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "currency", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'project_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'payment_method', type: 'text' }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "paymentMethod", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'receipt_url', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "receiptUrl", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'submitter_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "submitterId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reviewed_by', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "reviewedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'reviewed_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], ExpenseClaim.prototype, "reviewedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'review_note', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "reviewNote", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'approver_signature', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "approverSignature", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ExpenseClaim.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ExpenseClaim.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], ExpenseClaim.prototype, "createdBy", void 0);
exports.ExpenseClaim = ExpenseClaim = __decorate([
    (0, typeorm_1.Entity)({ name: 'expense_claims', schema: 'hr' })
], ExpenseClaim);
