"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeviceScansModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const attendance_window_entity_1 = require("./entities/attendance-window.entity");
const device_scan_entity_1 = require("./entities/device-scan.entity");
const device_scans_service_1 = require("./device-scans.service");
const device_scans_controller_1 = require("./device-scans.controller");
const attendance_windows_controller_1 = require("./attendance-windows.controller");
const device_user_map_controller_1 = require("./device-user-map.controller");
const device_receiver_service_1 = require("./device-receiver.service");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
const team_member_entity_1 = require("../team-members/entities/team-member.entity");
let DeviceScansModule = class DeviceScansModule {
};
exports.DeviceScansModule = DeviceScansModule;
exports.DeviceScansModule = DeviceScansModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([attendance_window_entity_1.AttendanceWindow, device_scan_entity_1.DeviceScan, user_entity_1.User, team_member_entity_1.TeamMember]), auth_module_1.AuthModule],
        controllers: [device_scans_controller_1.DeviceScansController, attendance_windows_controller_1.AttendanceWindowsController, device_user_map_controller_1.DeviceUserMapController],
        providers: [device_scans_service_1.DeviceScansService, device_receiver_service_1.DeviceReceiverService],
        exports: [device_scans_service_1.DeviceScansService],
    })
], DeviceScansModule);
