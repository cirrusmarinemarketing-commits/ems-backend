"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SettingsModule = void 0;
const common_1 = require("@nestjs/common");
const organization_module_1 = require("./organization/organization.module");
const notification_preferences_module_1 = require("./notification-preferences/notification-preferences.module");
const workflow_rules_module_1 = require("./workflow-rules/workflow-rules.module");
const audit_logs_module_1 = require("./audit-logs/audit-logs.module");
const roles_module_1 = require("./roles/roles.module");
const permissions_module_1 = require("./permissions/permissions.module");
const modules_module_1 = require("./modules/modules.module");
let SettingsModule = class SettingsModule {
};
exports.SettingsModule = SettingsModule;
exports.SettingsModule = SettingsModule = __decorate([
    (0, common_1.Module)({
        imports: [
            organization_module_1.OrganizationModule,
            notification_preferences_module_1.NotificationPreferenceModule,
            workflow_rules_module_1.WorkflowRuleModule,
            audit_logs_module_1.AuditLogModule,
            roles_module_1.RoleModule,
            permissions_module_1.PermissionModule,
            modules_module_1.SystemModuleModule,
        ],
    })
], SettingsModule);
