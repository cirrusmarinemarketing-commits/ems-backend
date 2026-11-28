"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MaintenanceScheduleModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const maintenance_schedule_entity_1 = require("./entities/maintenance-schedule.entity");
const maintenance_controller_1 = require("./maintenance.controller");
const maintenance_service_1 = require("./maintenance.service");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
let MaintenanceScheduleModule = class MaintenanceScheduleModule {
};
exports.MaintenanceScheduleModule = MaintenanceScheduleModule;
exports.MaintenanceScheduleModule = MaintenanceScheduleModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([maintenance_schedule_entity_1.MaintenanceSchedule, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [maintenance_controller_1.MaintenanceScheduleController],
        providers: [maintenance_service_1.MaintenanceScheduleService],
        exports: [maintenance_service_1.MaintenanceScheduleService],
    })
], MaintenanceScheduleModule);
