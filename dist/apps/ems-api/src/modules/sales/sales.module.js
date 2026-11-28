"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SalesModule = void 0;
const common_1 = require("@nestjs/common");
const recurring_templates_module_1 = require("./recurring-templates/recurring-templates.module");
const recurring_template_lines_module_1 = require("./recurring-template-lines/recurring-template-lines.module");
const invoices_module_1 = require("./invoices/invoices.module");
const invoice_lines_module_1 = require("./invoice-lines/invoice-lines.module");
const payments_module_1 = require("./payments/payments.module");
const quotations_module_1 = require("./quotations/quotations.module");
const quotation_lines_module_1 = require("./quotation-lines/quotation-lines.module");
const reports_module_1 = require("./reports/reports.module");
let SalesModule = class SalesModule {
};
exports.SalesModule = SalesModule;
exports.SalesModule = SalesModule = __decorate([
    (0, common_1.Module)({
        imports: [
            recurring_templates_module_1.RecurringTemplateModule,
            recurring_template_lines_module_1.RecurringTemplateLineModule,
            invoices_module_1.InvoiceModule,
            invoice_lines_module_1.InvoiceLineModule,
            payments_module_1.PaymentModule,
            quotations_module_1.QuotationModule,
            quotation_lines_module_1.QuotationLineModule,
            reports_module_1.ReportsModule,
        ],
    })
], SalesModule);
