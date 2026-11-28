"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DocTemplateModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const doc_template_entity_1 = require("./entities/doc-template.entity");
const templates_controller_1 = require("./templates.controller");
const templates_service_1 = require("./templates.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let DocTemplateModule = class DocTemplateModule {
};
exports.DocTemplateModule = DocTemplateModule;
exports.DocTemplateModule = DocTemplateModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([doc_template_entity_1.DocTemplate, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [templates_controller_1.DocTemplateController],
        providers: [templates_service_1.DocTemplateService],
        exports: [templates_service_1.DocTemplateService],
    })
], DocTemplateModule);
