"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupplierQuoteModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const supplier_quote_entity_1 = require("./entities/supplier-quote.entity");
const supplier_quotes_controller_1 = require("./supplier-quotes.controller");
const supplier_quotes_service_1 = require("./supplier-quotes.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let SupplierQuoteModule = class SupplierQuoteModule {
};
exports.SupplierQuoteModule = SupplierQuoteModule;
exports.SupplierQuoteModule = SupplierQuoteModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([supplier_quote_entity_1.SupplierQuote, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [supplier_quotes_controller_1.SupplierQuoteController],
        providers: [supplier_quotes_service_1.SupplierQuoteService],
        exports: [supplier_quotes_service_1.SupplierQuoteService],
    })
], SupplierQuoteModule);
