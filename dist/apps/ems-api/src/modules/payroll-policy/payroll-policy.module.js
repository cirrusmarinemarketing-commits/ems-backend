"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayrollPolicyModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const payroll_policy_setting_entity_1 = require("./entities/payroll-policy-setting.entity");
const payroll_policy_controller_1 = require("./payroll-policy.controller");
const payroll_policy_service_1 = require("./payroll-policy.service");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
// AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
// own User repository dependency in this module, same pattern as
// work-orders.module.ts.
let PayrollPolicyModule = class PayrollPolicyModule {
};
exports.PayrollPolicyModule = PayrollPolicyModule;
exports.PayrollPolicyModule = PayrollPolicyModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([payroll_policy_setting_entity_1.PayrollPolicySetting, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [payroll_policy_controller_1.PayrollPolicyController],
        providers: [payroll_policy_service_1.PayrollPolicyService],
        exports: [payroll_policy_service_1.PayrollPolicyService],
    })
], PayrollPolicyModule);
