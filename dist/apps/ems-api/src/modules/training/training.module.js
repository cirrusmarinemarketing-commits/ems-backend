"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TrainingRecordModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const training_record_entity_1 = require("./entities/training-record.entity");
const training_controller_1 = require("./training.controller");
const training_service_1 = require("./training.service");
const certifications_module_1 = require("./certifications/certifications.module");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
let TrainingRecordModule = class TrainingRecordModule {
};
exports.TrainingRecordModule = TrainingRecordModule;
exports.TrainingRecordModule = TrainingRecordModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([training_record_entity_1.TrainingRecord, user_entity_1.User]), certifications_module_1.CertificationModule, auth_module_1.AuthModule],
        controllers: [training_controller_1.TrainingRecordController],
        providers: [training_service_1.TrainingRecordService],
        exports: [training_service_1.TrainingRecordService],
    })
], TrainingRecordModule);
