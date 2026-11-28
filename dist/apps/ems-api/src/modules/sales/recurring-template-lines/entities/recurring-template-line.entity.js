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
exports.RecurringTemplateLine = void 0;
const typeorm_1 = require("typeorm");
// Maps to sales.recurring_invoice_template_lines. total is GENERATED ALWAYS
// AS (quantity * unit_price) STORED; every write here re-fires
// sales.recurring_template_lines_after_change, keeping the parent
// template's subtotal correct.
let RecurringTemplateLine = class RecurringTemplateLine {
};
exports.RecurringTemplateLine = RecurringTemplateLine;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], RecurringTemplateLine.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'template_id', type: 'uuid' }),
    __metadata("design:type", String)
], RecurringTemplateLine.prototype, "templateId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'item_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], RecurringTemplateLine.prototype, "itemId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'description', type: 'text' }),
    __metadata("design:type", String)
], RecurringTemplateLine.prototype, "description", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], RecurringTemplateLine.prototype, "quantity", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], RecurringTemplateLine.prototype, "unitPrice", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], RecurringTemplateLine.prototype, "total", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'sort_order', type: 'int' }),
    __metadata("design:type", Number)
], RecurringTemplateLine.prototype, "sortOrder", void 0);
exports.RecurringTemplateLine = RecurringTemplateLine = __decorate([
    (0, typeorm_1.Entity)({ name: 'recurring_invoice_template_lines', schema: 'sales' })
], RecurringTemplateLine);
