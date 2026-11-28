"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProcurementModule = void 0;
const common_1 = require("@nestjs/common");
const suppliers_module_1 = require("./suppliers/suppliers.module");
const quote_requests_module_1 = require("./quote-requests/quote-requests.module");
const quote_request_lines_module_1 = require("./quote-request-lines/quote-request-lines.module");
const supplier_quotes_module_1 = require("./supplier-quotes/supplier-quotes.module");
const supplier_quote_lines_module_1 = require("./supplier-quote-lines/supplier-quote-lines.module");
const purchase_orders_module_1 = require("./purchase-orders/purchase-orders.module");
const purchase_order_lines_module_1 = require("./purchase-order-lines/purchase-order-lines.module");
let ProcurementModule = class ProcurementModule {
};
exports.ProcurementModule = ProcurementModule;
exports.ProcurementModule = ProcurementModule = __decorate([
    (0, common_1.Module)({
        imports: [
            suppliers_module_1.SupplierModule,
            quote_requests_module_1.QuoteRequestModule,
            quote_request_lines_module_1.QuoteRequestLineModule,
            supplier_quotes_module_1.SupplierQuoteModule,
            supplier_quote_lines_module_1.SupplierQuoteLineModule,
            purchase_orders_module_1.PurchaseOrderModule,
            purchase_order_lines_module_1.PurchaseOrderLineModule,
        ],
    })
], ProcurementModule);
