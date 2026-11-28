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
exports.QuoteRequest = void 0;
const typeorm_1 = require("typeorm");
// Maps to procurement.quote_requests (RFQs) in database/schema.sql. No
// subtotal/tax/total on the header -- an RFQ requests quotes, it doesn't
// carry a monetary commitment itself (that's procurement.supplier_quotes).
let QuoteRequest = class QuoteRequest {
};
exports.QuoteRequest = QuoteRequest;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], QuoteRequest.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'request_number', type: 'text' }),
    __metadata("design:type", String)
], QuoteRequest.prototype, "requestNumber", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'title', type: 'text' }),
    __metadata("design:type", String)
], QuoteRequest.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuoteRequest.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'deadline', type: 'date' }),
    __metadata("design:type", String)
], QuoteRequest.prototype, "deadline", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], QuoteRequest.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'currency', type: 'char', length: 3 }),
    __metadata("design:type", String)
], QuoteRequest.prototype, "currency", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'project_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], QuoteRequest.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'awarded_supplier_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], QuoteRequest.prototype, "awardedSupplierId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], QuoteRequest.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], QuoteRequest.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], QuoteRequest.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], QuoteRequest.prototype, "createdBy", void 0);
exports.QuoteRequest = QuoteRequest = __decorate([
    (0, typeorm_1.Entity)({ name: 'quote_requests', schema: 'procurement' })
], QuoteRequest);
