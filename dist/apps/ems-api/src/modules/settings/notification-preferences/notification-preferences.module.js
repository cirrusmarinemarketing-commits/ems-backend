"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationPreferenceModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const notification_preference_entity_1 = require("./entities/notification-preference.entity");
const notification_preferences_controller_1 = require("./notification-preferences.controller");
const notification_preferences_service_1 = require("./notification-preferences.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let NotificationPreferenceModule = class NotificationPreferenceModule {
};
exports.NotificationPreferenceModule = NotificationPreferenceModule;
exports.NotificationPreferenceModule = NotificationPreferenceModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([notification_preference_entity_1.NotificationPreference, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [notification_preferences_controller_1.NotificationPreferenceController],
        providers: [notification_preferences_service_1.NotificationPreferenceService],
        exports: [notification_preferences_service_1.NotificationPreferenceService],
    })
], NotificationPreferenceModule);
