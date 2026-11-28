"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProjectWorkOrdersModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const project_work_orders_controller_1 = require("./project-work-orders.controller");
const work_orders_module_1 = require("../work-orders/work-orders.module");
const projects_module_1 = require("../projects/projects.module");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 2: a new module (not an extension of WorkOrderModule --
// the task says "new modules for items 2 and 3"). Imports WorkOrderModule
// to reuse WorkOrderService (createForProject/updateForProject/
// findByProjectId/syncTechnicians, all new/existing methods, none
// changed) and ProjectsModule for the 404-on-missing-project check.
// Neither WorkOrderModule nor ProjectsModule imports this module back, so
// this stays one-directional.
let ProjectWorkOrdersModule = class ProjectWorkOrdersModule {
};
exports.ProjectWorkOrdersModule = ProjectWorkOrdersModule;
exports.ProjectWorkOrdersModule = ProjectWorkOrdersModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([user_entity_1.User]), work_orders_module_1.WorkOrderModule, projects_module_1.ProjectsModule, auth_module_1.AuthModule],
        controllers: [project_work_orders_controller_1.ProjectWorkOrdersController],
    })
], ProjectWorkOrdersModule);
