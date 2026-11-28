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
Object.defineProperty(exports, "__esModule", { value: true });
exports.AutoCloseSessionsController = void 0;
const common_1 = require("@nestjs/common");
const auto_close_sessions_task_1 = require("./auto-close-sessions.task");
const jwt_auth_guard_1 = require("../../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../../auth/decorators/require-permission.decorator");
// [Attendance/technician-report flow redesign, Part 4 verification] Kept as
// a real, long-term endpoint (mirrors inventory_sys's own
// POST /tasks/run-overdue-check) rather than removed after verification --
// a way to force-run the auto-close job on demand is a genuinely useful
// ops action, not just test scaffolding. Gated on attendance.update
// (Owner/Admin/Manager, per the seeded RBAC graph) rather than bare
// JwtAuthGuard -- unlike inventory_sys, this app already has a real
// permission system, and this is exactly the kind of administrative/
// maintenance action the "update"-tier convention elsewhere in this repo
// already gates.
let AutoCloseSessionsController = class AutoCloseSessionsController {
    constructor(task) {
        this.task = task;
    }
    async runAutoClose() {
        const result = await this.task.run();
        return { message: 'Auto-close run completed', ...result };
    }
};
exports.AutoCloseSessionsController = AutoCloseSessionsController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.update'),
    (0, common_1.Post)('auto-close/run'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AutoCloseSessionsController.prototype, "runAutoClose", null);
exports.AutoCloseSessionsController = AutoCloseSessionsController = __decorate([
    (0, common_1.Controller)('work-sessions'),
    __metadata("design:paramtypes", [auto_close_sessions_task_1.AutoCloseSessionsTask])
], AutoCloseSessionsController);
