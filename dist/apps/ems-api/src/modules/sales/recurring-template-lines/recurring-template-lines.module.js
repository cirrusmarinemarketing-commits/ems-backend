"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RecurringTemplateLineModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const recurring_template_line_entity_1 = require("./entities/recurring-template-line.entity");
const recurring_template_lines_controller_1 = require("./recurring-template-lines.controller");
const recurring_template_lines_service_1 = require("./recurring-template-lines.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let RecurringTemplateLineModule = class RecurringTemplateLineModule {
};
exports.RecurringTemplateLineModule = RecurringTemplateLineModule;
exports.RecurringTemplateLineModule = RecurringTemplateLineModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([recurring_template_line_entity_1.RecurringTemplateLine, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [recurring_template_lines_controller_1.RecurringTemplateLineController],
        providers: [recurring_template_lines_service_1.RecurringTemplateLineService],
        exports: [recurring_template_lines_service_1.RecurringTemplateLineService],
    })
], RecurringTemplateLineModule);
