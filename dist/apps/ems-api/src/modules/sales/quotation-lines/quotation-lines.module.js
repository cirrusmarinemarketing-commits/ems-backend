"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.QuotationLineModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const quotation_line_entity_1 = require("./entities/quotation-line.entity");
const quotation_lines_controller_1 = require("./quotation-lines.controller");
const quotation_lines_service_1 = require("./quotation-lines.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let QuotationLineModule = class QuotationLineModule {
};
exports.QuotationLineModule = QuotationLineModule;
exports.QuotationLineModule = QuotationLineModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([quotation_line_entity_1.QuotationLine, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [quotation_lines_controller_1.QuotationLineController],
        providers: [quotation_lines_service_1.QuotationLineService],
        exports: [quotation_lines_service_1.QuotationLineService],
    })
], QuotationLineModule);
