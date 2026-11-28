"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupplierLookupModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const supplier_lookup_controller_1 = require("./supplier-lookup.controller");
const supplier_lookup_service_1 = require("./supplier-lookup.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
// JwtAuthGuard needs the User repository bound directly in this module's
// graph (same convention uploads.module.ts already established in
// Round 7, after that exact gap was found by actually starting the
// server, not assumed).
let SupplierLookupModule = class SupplierLookupModule {
};
exports.SupplierLookupModule = SupplierLookupModule;
exports.SupplierLookupModule = SupplierLookupModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [supplier_lookup_controller_1.SupplierLookupController],
        providers: [supplier_lookup_service_1.SupplierLookupService],
    })
], SupplierLookupModule);
