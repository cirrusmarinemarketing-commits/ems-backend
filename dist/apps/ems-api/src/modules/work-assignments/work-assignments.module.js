"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkAssignmentModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const work_assignment_entity_1 = require("./entities/work-assignment.entity");
const work_assignments_controller_1 = require("./work-assignments.controller");
const work_assignments_service_1 = require("./work-assignments.service");
const work_order_entity_1 = require("../work-orders/entities/work-order.entity");
const team_members_module_1 = require("../team-members/team-members.module");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
// [My Work filtering fix] WorkOrder is registered as a bare entity (not by
// importing WorkOrderModule) so WorkAssignmentService can filter out
// assignments pointing at a completed Work Order (excludeCompletedWorkOrders)
// without depending on WorkOrderModule -- WorkOrderModule already imports
// WorkAssignmentModule (for the Work Order visibility fix), so importing it
// back here would be circular. Same avoidance pattern already used for
// WorkSession/WorkProgressUpdate in work-orders.module.ts.
//
// [Phase 1 — Authorization Hardening] TeamMemberModule/AuthModule added so
// the controller can resolve "who is the caller" for the self-service GET
// exception and the JwtAuthGuard/PermissionGuard pair -- neither imports
// WorkAssignmentModule back, so this introduces no circularity either.
// TypeOrmModule.forFeature([User]) here too, same pattern as every other
// guarded module in this task.
let WorkAssignmentModule = class WorkAssignmentModule {
};
exports.WorkAssignmentModule = WorkAssignmentModule;
exports.WorkAssignmentModule = WorkAssignmentModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([work_assignment_entity_1.WorkAssignment, work_order_entity_1.WorkOrder, user_entity_1.User]), team_members_module_1.TeamMemberModule, auth_module_1.AuthModule],
        controllers: [work_assignments_controller_1.WorkAssignmentController],
        providers: [work_assignments_service_1.WorkAssignmentService],
        exports: [work_assignments_service_1.WorkAssignmentService],
    })
], WorkAssignmentModule);
