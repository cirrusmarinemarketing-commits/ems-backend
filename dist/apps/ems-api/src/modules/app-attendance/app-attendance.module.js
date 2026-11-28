"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppAttendanceModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const device_scan_entity_1 = require("../device-scans/entities/device-scan.entity");
const device_scans_module_1 = require("../device-scans/device-scans.module");
const auth_module_1 = require("../auth/auth.module");
const storage_module_1 = require("../storage/storage.module");
const user_entity_1 = require("../user-access/entities/user.entity");
const app_attendance_controller_1 = require("./app-attendance.controller");
const app_attendance_service_1 = require("./app-attendance.service");
// claude_prompt.txt (v84 -- App Attendance Backend Implementation):
// DeviceScansModule is imported for its exported DeviceScansService
// (device-scans.module.ts, unchanged) -- used here only for
// findAllWindows(), the one existing public method this new service
// genuinely reuses, not modified or extended. DeviceScan is registered
// directly here too (same already-established pattern as every other
// module in this app independently registering User for its own guards,
// e.g. ClockAttendanceModule/DeviceScansModule each do this without
// importing each other) -- the new service needs its own transactional
// access to this entity (advisory lock + targeted insert + recompute),
// which DeviceScansService does not expose and this phase must not add to
// it. AuthModule/User follow the identical JwtAuthGuard/PermissionGuard
// support pattern every other authenticated module already uses.
// claude_prompt.txt (v151 -- Storage Authorization + Attendance Photo
// Integration): StorageModule added so AppAttendanceService can inject
// StorageService (selfieStorageKey validation, §5.2) -- exported from that
// module already, same already-established cross-module pattern this file
// uses for DeviceScansModule/AuthModule.
let AppAttendanceModule = class AppAttendanceModule {
};
exports.AppAttendanceModule = AppAttendanceModule;
exports.AppAttendanceModule = AppAttendanceModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([device_scan_entity_1.DeviceScan, user_entity_1.User]), device_scans_module_1.DeviceScansModule, auth_module_1.AuthModule, storage_module_1.StorageModule],
        controllers: [app_attendance_controller_1.AppAttendanceController],
        providers: [app_attendance_service_1.AppAttendanceService],
    })
], AppAttendanceModule);
