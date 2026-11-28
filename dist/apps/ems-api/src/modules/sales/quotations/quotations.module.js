"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.QuotationModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const quotation_entity_1 = require("./entities/quotation.entity");
const quotation_external_group_entity_1 = require("./entities/quotation-external-group.entity");
const quotation_external_part_entity_1 = require("./entities/quotation-external-part.entity");
const quotations_controller_1 = require("./quotations.controller");
const quotations_service_1 = require("./quotations.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let QuotationModule = class QuotationModule {
};
exports.QuotationModule = QuotationModule;
exports.QuotationModule = QuotationModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([quotation_entity_1.Quotation, quotation_external_group_entity_1.QuotationExternalGroup, quotation_external_part_entity_1.QuotationExternalPart, user_entity_1.User]),
            auth_module_1.AuthModule,
        ],
        controllers: [quotations_controller_1.QuotationController],
        providers: [quotations_service_1.QuotationService],
        exports: [quotations_service_1.QuotationService],
    })
], QuotationModule);
