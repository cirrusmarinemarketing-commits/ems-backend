"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.VesselsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const vessel_entity_1 = require("./entities/vessel.entity");
const vessels_controller_1 = require("./vessels.controller");
const vessel_projects_controller_1 = require("./vessel-projects.controller");
const vessels_service_1 = require("./vessels.service");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
const projects_module_1 = require("../projects/projects.module");
// User imported alongside AuthModule so JwtAuthGuard's own dependencies
// resolve (the established lesson from this codebase's own uploads.module.ts
// DI fix, applied proactively here).
//
// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 1: "extend the vessels module for item 1" --
// VesselProjectsController added here, not a separate module. ProjectsModule
// imported so it can reuse ProjectsService (unchanged methods plus the new
// findAllByVesselId) -- ProjectsModule itself only imports TaskModule/
// AuthModule, neither of which imports VesselsModule back, so this isn't
// circular.
let VesselsModule = class VesselsModule {
};
exports.VesselsModule = VesselsModule;
exports.VesselsModule = VesselsModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([vessel_entity_1.Vessel, user_entity_1.User]), auth_module_1.AuthModule, projects_module_1.ProjectsModule],
        controllers: [vessels_controller_1.VesselsController, vessel_projects_controller_1.VesselProjectsController],
        providers: [vessels_service_1.VesselsService],
        exports: [vessels_service_1.VesselsService],
    })
], VesselsModule);
