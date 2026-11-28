"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeviceScansController = void 0;
const common_1 = require("@nestjs/common");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
const device_scans_service_1 = require("./device-scans.service");
const query_device_scans_dto_1 = require("./dto/query-device-scans.dto");
// claude_prompt.txt §5: "Only callers with the elevated permission may use
// these" -- see this module's Report for why `device_scans.read` (rather
// than reusing attendance.update) was chosen: this is a genuinely new,
// distinct resource, and there is no self-service tier for it at all
// (unlike AttendanceRecordController's own "everyone holds .read, only
// Admin/Manager/Owner also hold .update" split) -- granting
// `device_scans.read` only to Admin/Manager/Owner in the migration is what
// makes the single permission check below already "elevated-only".
let DeviceScansController = class DeviceScansController {
    constructor(service) {
        this.service = service;
    }
    async findAll(query) {
        return this.service.findScans(query);
    }
};
exports.DeviceScansController = DeviceScansController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('device_scans.read'),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [query_device_scans_dto_1.QueryDeviceScansDto]),
    __metadata("design:returntype", Promise)
], DeviceScansController.prototype, "findAll", null);
exports.DeviceScansController = DeviceScansController = __decorate([
    (0, common_1.Controller)('device-scans'),
    __metadata("design:paramtypes", [device_scans_service_1.DeviceScansService])
], DeviceScansController);
