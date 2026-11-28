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
exports.RecurringInvoiceTemplate = void 0;
const typeorm_1 = require("typeorm");
// Maps to sales.recurring_invoice_templates in database/schema.sql. subtotal
// is trigger-maintained from recurring_invoice_template_lines; tax_amount/
// total are GENERATED ALWAYS STORED columns; generated_count/
// last_generated_date are trigger-maintained by
// sales.sync_recurring_template_generated_count whenever a sales.invoice
// referencing this template is inserted -- none of the five are settable
// through this app.
let RecurringInvoiceTemplate = class RecurringInvoiceTemplate {
};
exports.RecurringInvoiceTemplate = RecurringInvoiceTemplate;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'name', type: 'text' }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'client_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "clientId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'client_name', type: 'text' }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "clientName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'client_email', type: 'text', nullable: true }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "clientEmail", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'client_address', type: 'text', nullable: true }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "clientAddress", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'frequency', type: 'varchar' }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "frequency", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'start_date', type: 'date' }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "startDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'end_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "endDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'next_due_date', type: 'date' }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "nextDueDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'due_days', type: 'int' }),
    __metadata("design:type", Number)
], RecurringInvoiceTemplate.prototype, "dueDays", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'subtotal', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "subtotal", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'tax_rate', type: 'numeric', precision: 5, scale: 2, nullable: true }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "taxRate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'tax_amount', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "taxAmount", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'total', type: 'numeric', precision: 14, scale: 2 }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "total", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'currency', type: 'char', length: 3 }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "currency", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'generated_count', type: 'int' }),
    __metadata("design:type", Number)
], RecurringInvoiceTemplate.prototype, "generatedCount", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'last_generated_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "lastGeneratedDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], RecurringInvoiceTemplate.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], RecurringInvoiceTemplate.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], RecurringInvoiceTemplate.prototype, "createdBy", void 0);
exports.RecurringInvoiceTemplate = RecurringInvoiceTemplate = __decorate([
    (0, typeorm_1.Entity)({ name: 'recurring_invoice_templates', schema: 'sales' })
], RecurringInvoiceTemplate);
