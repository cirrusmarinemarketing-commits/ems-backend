"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ActivityLogEntryModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const activity_log_entry_entity_1 = require("./entities/activity-log-entry.entity");
const activity_feed_controller_1 = require("./activity-feed.controller");
const activity_feed_service_1 = require("./activity-feed.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let ActivityLogEntryModule = class ActivityLogEntryModule {
};
exports.ActivityLogEntryModule = ActivityLogEntryModule;
exports.ActivityLogEntryModule = ActivityLogEntryModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([activity_log_entry_entity_1.ActivityLogEntry, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [activity_feed_controller_1.ActivityLogEntryController],
        providers: [activity_feed_service_1.ActivityLogEntryService],
        exports: [activity_feed_service_1.ActivityLogEntryService],
    })
], ActivityLogEntryModule);
