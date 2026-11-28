"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SafetyIncidentModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const safety_incident_entity_1 = require("./entities/safety-incident.entity");
const safety_controller_1 = require("./safety.controller");
const safety_service_1 = require("./safety.service");
const quality_control_module_1 = require("./quality-control/quality-control.module");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
let SafetyIncidentModule = class SafetyIncidentModule {
};
exports.SafetyIncidentModule = SafetyIncidentModule;
exports.SafetyIncidentModule = SafetyIncidentModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([safety_incident_entity_1.SafetyIncident, user_entity_1.User]), quality_control_module_1.QcInspectionModule, auth_module_1.AuthModule],
        controllers: [safety_controller_1.SafetyIncidentController],
        providers: [safety_service_1.SafetyIncidentService],
        exports: [safety_service_1.SafetyIncidentService],
    })
], SafetyIncidentModule);
