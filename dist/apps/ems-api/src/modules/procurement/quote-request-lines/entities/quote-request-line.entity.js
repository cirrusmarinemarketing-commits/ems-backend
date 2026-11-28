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
exports.QuoteRequestLine = void 0;
const typeorm_1 = require("typeorm");
// Maps to procurement.quote_request_lines in database/schema.sql. No child
// created_by/updated_at -- scoped entirely through quote_request_id. No
// generated total column either (target_price is optional line-level
// guidance, not a computed line total like the other line tables).
let QuoteRequestLine = class QuoteRequestLine {
};
exports.QuoteRequestLine = QuoteRequestLine;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], QuoteRequestLine.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quote_request_id', type: 'uuid' }),
    __metadata("design:type", String)
], QuoteRequestLine.prototype, "quoteRequestId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'item_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], QuoteRequestLine.prototype, "itemId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text' }),
    __metadata("design:type", String)
], QuoteRequestLine.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], QuoteRequestLine.prototype, "quantity", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit', type: 'text' }),
    __metadata("design:type", String)
], QuoteRequestLine.prototype, "unit", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'target_price', type: 'numeric', precision: 14, scale: 2, nullable: true }),
    __metadata("design:type", String)
], QuoteRequestLine.prototype, "targetPrice", void 0);
exports.QuoteRequestLine = QuoteRequestLine = __decorate([
    (0, typeorm_1.Entity)({ name: 'quote_request_lines', schema: 'procurement' })
], QuoteRequestLine);
