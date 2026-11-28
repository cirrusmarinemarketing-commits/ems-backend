"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeaveRequestModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const leave_request_entity_1 = require("./entities/leave-request.entity");
const leave_controller_1 = require("./leave.controller");
const leave_service_1 = require("./leave.service");
const balances_module_1 = require("./balances/balances.module");
const ledger_module_1 = require("./ledger/ledger.module");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
// AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
// own User repository dependency in this module, same pattern as
// work-orders.module.ts.
let LeaveRequestModule = class LeaveRequestModule {
};
exports.LeaveRequestModule = LeaveRequestModule;
exports.LeaveRequestModule = LeaveRequestModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([leave_request_entity_1.LeaveRequest, user_entity_1.User]), balances_module_1.LeaveBalanceModule, ledger_module_1.LeaveBalanceAdjustmentModule, auth_module_1.AuthModule],
        controllers: [leave_controller_1.LeaveRequestController],
        providers: [leave_service_1.LeaveRequestService],
        exports: [leave_service_1.LeaveRequestService],
    })
], LeaveRequestModule);
