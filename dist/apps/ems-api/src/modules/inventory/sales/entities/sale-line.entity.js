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
exports.SaleLine = void 0;
const typeorm_1 = require("typeorm");
// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 2: maps to the Round 1 inventory.sale_lines.
// originalPrice is the master price at request time; soldPrice defaults
// to it when not explicitly overridden ("sold price (equal if
// unchanged)"). lineTotal is a database-generated column
// (quantity * sold_price, STORED) -- read-only here, never written.
let SaleLine = class SaleLine {
};
exports.SaleLine = SaleLine;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], SaleLine.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'sale_id', type: 'uuid' }),
    __metadata("design:type", String)
], SaleLine.prototype, "saleId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'part_id', type: 'uuid' }),
    __metadata("design:type", String)
], SaleLine.prototype, "partId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], SaleLine.prototype, "quantity", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'original_price', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], SaleLine.prototype, "originalPrice", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'sold_price', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], SaleLine.prototype, "soldPrice", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'line_total', type: 'numeric', precision: 14, scale: 2, insert: false, update: false }),
    __metadata("design:type", String)
], SaleLine.prototype, "lineTotal", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], SaleLine.prototype, "createdAt", void 0);
exports.SaleLine = SaleLine = __decorate([
    (0, typeorm_1.Entity)({ name: 'sale_lines', schema: 'inventory' })
], SaleLine);
