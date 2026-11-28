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
exports.WorkflowAutomatorController = void 0;
const common_1 = require("@nestjs/common");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
// Rule configuration is real data (automation.workflow_rules, exposed via
// settings/workflow-rules). There is no execution-log table in
// database/schema.sql, so this stub documents where the real config lives
// instead of pretending run history is persisted.
let WorkflowAutomatorController = class WorkflowAutomatorController {
    status() {
        return {
            status: 'not_implemented',
            reason: 'No execution-log table exists yet; rule configuration lives at /settings/workflow-rules.',
            configuredVia: '/api/v1/ems/settings/workflow-rules',
        };
    }
};
exports.WorkflowAutomatorController = WorkflowAutomatorController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('automation.read'),
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], WorkflowAutomatorController.prototype, "status", null);
exports.WorkflowAutomatorController = WorkflowAutomatorController = __decorate([
    (0, common_1.Controller)('workflow-automator')
], WorkflowAutomatorController);
