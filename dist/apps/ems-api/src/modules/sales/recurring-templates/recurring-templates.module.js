"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RecurringTemplateModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const recurring_invoice_template_entity_1 = require("./entities/recurring-invoice-template.entity");
const recurring_templates_controller_1 = require("./recurring-templates.controller");
const recurring_templates_service_1 = require("./recurring-templates.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let RecurringTemplateModule = class RecurringTemplateModule {
};
exports.RecurringTemplateModule = RecurringTemplateModule;
exports.RecurringTemplateModule = RecurringTemplateModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([recurring_invoice_template_entity_1.RecurringInvoiceTemplate, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [recurring_templates_controller_1.RecurringTemplateController],
        providers: [recurring_templates_service_1.RecurringTemplateService],
        exports: [recurring_templates_service_1.RecurringTemplateService],
    })
], RecurringTemplateModule);
