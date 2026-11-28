"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ScheduledJobModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const scheduled_job_entity_1 = require("./entities/scheduled-job.entity");
const scheduling_controller_1 = require("./scheduling.controller");
const scheduling_service_1 = require("./scheduling.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let ScheduledJobModule = class ScheduledJobModule {
};
exports.ScheduledJobModule = ScheduledJobModule;
exports.ScheduledJobModule = ScheduledJobModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([scheduled_job_entity_1.ScheduledJob, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [scheduling_controller_1.ScheduledJobController],
        providers: [scheduling_service_1.ScheduledJobService],
        exports: [scheduling_service_1.ScheduledJobService],
    })
], ScheduledJobModule);
