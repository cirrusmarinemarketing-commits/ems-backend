"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OverviewModule = void 0;
const common_1 = require("@nestjs/common");
const dashboard_module_1 = require("./dashboard/dashboard.module");
const activity_feed_module_1 = require("./activity-feed/activity-feed.module");
const notifications_module_1 = require("./notifications/notifications.module");
const calendar_module_1 = require("./calendar/calendar.module");
const reminders_module_1 = require("./reminders/reminders.module");
let OverviewModule = class OverviewModule {
};
exports.OverviewModule = OverviewModule;
exports.OverviewModule = OverviewModule = __decorate([
    (0, common_1.Module)({
        imports: [dashboard_module_1.DashboardModule, activity_feed_module_1.ActivityLogEntryModule, notifications_module_1.NotificationModule, calendar_module_1.CalendarModule, reminders_module_1.ReminderModule],
    })
], OverviewModule);
