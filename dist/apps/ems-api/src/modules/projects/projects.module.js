"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProjectsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const project_entity_1 = require("./entities/project.entity");
const projects_controller_1 = require("./projects.controller");
const projects_service_1 = require("./projects.service");
const tasks_module_1 = require("./tasks/tasks.module");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
let ProjectsModule = class ProjectsModule {
};
exports.ProjectsModule = ProjectsModule;
exports.ProjectsModule = ProjectsModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([project_entity_1.Project, user_entity_1.User]), tasks_module_1.TaskModule, auth_module_1.AuthModule],
        controllers: [projects_controller_1.ProjectsController],
        providers: [projects_service_1.ProjectsService],
        // [Selection lists -- item 5] Exported so WorkSessionModule can check a
        // Project target's status before allowing Check-in (symmetric with the
        // existing completed-Work-Order Check-in guard).
        exports: [projects_service_1.ProjectsService],
    })
], ProjectsModule);
