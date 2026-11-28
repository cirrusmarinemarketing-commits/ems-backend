"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkOrderModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const work_order_entity_1 = require("./entities/work-order.entity");
const work_orders_controller_1 = require("./work-orders.controller");
const work_orders_service_1 = require("./work-orders.service");
const scheduling_module_1 = require("./scheduling/scheduling.module");
const work_session_entity_1 = require("../work-sessions/entities/work-session.entity");
const work_progress_update_entity_1 = require("../work-progress/entities/work-progress-update.entity");
const team_members_module_1 = require("../team-members/team-members.module");
const team_member_entity_1 = require("../team-members/entities/team-member.entity");
const work_assignments_module_1 = require("../work-assignments/work-assignments.module");
const work_assignment_entity_1 = require("../work-assignments/entities/work-assignment.entity");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
// [Inventory addendum] work-orders/parts (work_order_parts) removed --
// superseded by the top-level JobPartModule (operations.job_parts), wired
// into AppModule directly since a job_parts line can belong to a work order,
// a technician report, or both.
//
// [Work Order lifecycle] WorkSession/WorkProgressUpdate are registered here
// as ENTITIES (TypeOrmModule.forFeature), not by importing
// WorkSessionModule/WorkProgressModule -- WorkSessionService already
// imports WorkOrderModule (to apply checkout job-status), so importing
// either of those modules back here would be a circular module
// dependency. WorkOrderService only needs read-only repository access to
// check "does this Work Order have an open session" / "what was its last
// reported progress", so a bare entity registration is enough and avoids
// forwardRef() entirely.
//
// [Work Order visibility fix] TeamMemberModule/WorkAssignmentModule/
// AuthModule are added so the controller can resolve "who is the caller"
// and "what are they assigned to" -- WorkAssignmentModule registers WorkOrder
// only as a bare entity (see work-assignments.module.ts), never imports this
// module back, so this stays a one-directional dependency, not a cycle.
// AuthModule doesn't export TypeOrmModule, so User is separately registered
// here too, exactly as TechnicianReportModule already does for the same
// guard (JwtAuthGuard needs its own User repository binding in every
// consumer module).
//
// [Multi-technician assignment] WorkAssignment/TeamMember are ALSO
// registered as bare entities (not just imported via their modules) so
// WorkOrderService itself can read/write hr.work_assignments directly --
// batched "attach the assigned technicians to every Work Order in this
// list" on every read, and "reconcile this Work Order's assignments to
// exactly this set of team member ids" on create/update. Same bare-entity
// pattern already used for WorkSession/WorkProgressUpdate above, for the
// same reason: WorkAssignmentModule/TeamMemberModule already import each
// other in ways that would make a full module import circular from here.
let WorkOrderModule = class WorkOrderModule {
};
exports.WorkOrderModule = WorkOrderModule;
exports.WorkOrderModule = WorkOrderModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([work_order_entity_1.WorkOrder, work_session_entity_1.WorkSession, work_progress_update_entity_1.WorkProgressUpdate, user_entity_1.User, work_assignment_entity_1.WorkAssignment, team_member_entity_1.TeamMember]),
            scheduling_module_1.ScheduledJobModule,
            team_members_module_1.TeamMemberModule,
            work_assignments_module_1.WorkAssignmentModule,
            auth_module_1.AuthModule,
        ],
        controllers: [work_orders_controller_1.WorkOrderController],
        providers: [work_orders_service_1.WorkOrderService],
        exports: [work_orders_service_1.WorkOrderService],
    })
], WorkOrderModule);
