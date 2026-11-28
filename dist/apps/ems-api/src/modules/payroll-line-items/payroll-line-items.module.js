"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayrollLineItemModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const payroll_line_item_entity_1 = require("./entities/payroll-line-item.entity");
const payroll_record_entity_1 = require("../payroll/entities/payroll-record.entity");
const payroll_line_items_controller_1 = require("./payroll-line-items.controller");
const payroll_line_items_service_1 = require("./payroll-line-items.service");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
let PayrollLineItemModule = class PayrollLineItemModule {
};
exports.PayrollLineItemModule = PayrollLineItemModule;
exports.PayrollLineItemModule = PayrollLineItemModule = __decorate([
    (0, common_1.Module)({
        // PayrollRecord is registered here too (not imported via PayrollModule) so
        // this module can check the parent record's status without depending on
        // the whole payroll module -- avoids a payroll <-> payroll-line-items
        // <-> payroll-periods import cycle. AuthModule/User added so
        // JwtAuthGuard/PermissionGuard can resolve their own User repository
        // dependency in this module, same pattern as work-orders.module.ts.
        imports: [typeorm_1.TypeOrmModule.forFeature([payroll_line_item_entity_1.PayrollLineItem, payroll_record_entity_1.PayrollRecord, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [payroll_line_items_controller_1.PayrollLineItemController],
        providers: [payroll_line_items_service_1.PayrollLineItemService],
        exports: [payroll_line_items_service_1.PayrollLineItemService],
    })
], PayrollLineItemModule);
