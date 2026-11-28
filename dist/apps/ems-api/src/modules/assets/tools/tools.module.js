"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ToolModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const tool_entity_1 = require("./entities/tool.entity");
const tools_controller_1 = require("./tools.controller");
const tools_service_1 = require("./tools.service");
const checkouts_module_1 = require("./checkouts/checkouts.module");
const maintenance_module_1 = require("./maintenance/maintenance.module");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let ToolModule = class ToolModule {
};
exports.ToolModule = ToolModule;
exports.ToolModule = ToolModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([tool_entity_1.Tool, user_entity_1.User]), checkouts_module_1.ToolCheckoutModule, maintenance_module_1.ToolMaintenanceModule, auth_module_1.AuthModule],
        controllers: [tools_controller_1.ToolController],
        providers: [tools_service_1.ToolService],
        exports: [tools_service_1.ToolService],
    })
], ToolModule);
