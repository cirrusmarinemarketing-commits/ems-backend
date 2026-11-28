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
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.JobPartController = void 0;
const common_1 = require("@nestjs/common");
const job_parts_service_1 = require("./job-parts.service");
const create_job_part_dto_1 = require("./dto/create-job-part.dto");
const update_job_part_dto_1 = require("./dto/update-job-part.dto");
const request_job_part_dto_1 = require("./dto/request-job-part.dto");
const issue_job_part_dto_1 = require("./dto/issue-job-part.dto");
const use_job_part_dto_1 = require("./dto/use-job-part.dto");
const return_job_part_dto_1 = require("./dto/return-job-part.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const permissions_service_1 = require("../auth/permissions.service");
const team_members_service_1 = require("../team-members/team-members.service");
const work_assignments_service_1 = require("../work-assignments/work-assignments.service");
const user_entity_1 = require("../user-access/entities/user.entity");
const warehouses_service_1 = require("../inventory/warehouses/warehouses.service");
const warehouse_entity_1 = require("../inventory/stock-operations/entities/warehouse.entity");
const work_sessions_service_1 = require("../work-sessions/work-sessions.service");
const UUID_PARAM = ':id';
// Action endpoints (request/issue/use/return/cancel) rather than a single
// generic PATCH for the status/quantity lifecycle -- the legal transitions
// and quantity math are non-obvious enough (INVENTORY_PARTS_PROPOSAL.md §2)
// that naming the actual business action is clearer than exposing
// { status, quantityIssued, ... } as raw fields for a client to get wrong.
// The DB's state-machine trigger is still the actual authority: an illegal
// call here comes back as a 400 with the trigger's own message, not a silent
// no-op.
//
// [Phase 1 — Authorization Hardening] Job Parts has no permission module of
// its own (confirmed -- core.permissions has no job_parts.* rows, and adding
// one would need a new core.modules row this task doesn't call for). Reuses
// the already-seeded `inventory` module instead: `inventory.read` gates
// every GET (Staff already holds it); `inventory.create` gates every
// stock-affecting/request/edit action (Staff already holds this too, and
// every one of these routes goes through JobPartService's own validated
// lifecycle -- never the raw stock ledger directly -- so this does NOT hand
// technicians the "arbitrary manual stock movement" access the task
// forbids, see stock-movements.controller.ts's own note); `inventory.update`
// (Owner/Admin/Manager only) both gates DELETE and doubles as the "sees/acts
// on every Work Order's Job Parts, not just assigned ones" override,
// mirroring the exact `work_orders.update`-as-override convention
// `work-orders.controller.ts` already uses. Below that override, every
// route scopes to the caller's own `hr.work_assignments` rows -- identical
// mechanism, not a second one.
//
// One residual gap, deliberate and documented rather than silently left:
// a job_parts row created via the legacy `technicianReportId`-only path
// (no `workOrderId` at all -- Decision 2/the approved Stage-2 spec defers
// removing this path to a later phase) has no Work Order to assignment-check
// against. For that narrow case, authentication + the base `inventory.*`
// permission is the only gate available here; closing it fully means
// closing the private-report path itself, which is explicitly out of scope
// for this authorization-only phase.
let JobPartController = class JobPartController {
    constructor(service, teamMemberService, workAssignmentService, permissionsService, warehousesService, 
    // [Ad-hoc-checkin job-parts visibility fix] Already imported into
    // JobPartModule (WorkSessionService's own consumer there is
    // JobPartService, for resolveWorkSessionId()) -- reused here, not a
    // second wiring, to recognize "checked in via Check In to Other Work,
    // no formal assignment" as a real reason to have access.
    workSessionService) {
        this.service = service;
        this.teamMemberService = teamMemberService;
        this.workAssignmentService = workAssignmentService;
        this.permissionsService = permissionsService;
        this.warehousesService = warehousesService;
        this.workSessionService = workSessionService;
    }
    // [Explicit plan-time warehouse] Thin, narrowed view onto
    // WarehousesService.findAll() -- filters to active-only and trims the
    // shape to just {id, name, code, status}, same as InventoryClientService.
    // listWarehouses() used to (now retired, [Merge step 4g]): the full
    // listing includes every warehouse regardless of status, more than this
    // plan-time selector needs, and other real consumers of the full listing
    // (warehouse management via WarehousesController itself) still need
    // every warehouse. Registered ahead of the UUID_PARAM routes below for
    // readability, same as 'summary' -- no actual ordering conflict, that
    // regex never matches the literal segment 'warehouses'. Same
    // inventory.read gate as every other list endpoint on this controller;
    // no work-assignment scoping needed, a warehouse isn't scoped to a Work
    // Order.
    async listWarehouses() {
        const warehouses = await this.warehousesService.findAll();
        return warehouses
            .filter((w) => w.status === warehouse_entity_1.WarehouseStatus.ACTIVE)
            .map((w) => ({ id: w.id, name: w.name, code: w.code, status: w.status }));
    }
    async canSeeAllJobParts(userId) {
        const codes = await this.permissionsService.getPermissionCodesForUser(userId);
        return codes.has('inventory.update');
    }
    async assignedWorkOrderIds(userId) {
        const me = await this.teamMemberService.findByUserId(userId);
        if (!me)
            return [];
        const assignments = await this.workAssignmentService.findAll({ teamMemberId: me.id });
        return assignments.filter((a) => a.workOrderId).map((a) => a.workOrderId);
    }
    // [Ad-hoc-checkin job-parts visibility fix] "Check In to Other Work"
    // (MyWorkPage.tsx) deliberately requires NO prior hr.work_assignments
    // row -- a technician who used that path legitimately worked the Work
    // Order (a real hr.work_sessions row ties them to it, checked-in at any
    // point, not only a currently-open session) but had no way to ever see
    // or act on the Job Parts from that session. No status filter here on
    // purpose: a completed or even cancelled session still proves they were
    // genuinely checked in to that Work Order at some point, which is the
    // actual signal this is checking for -- not "are they working on it
    // right now."
    async sessionWorkOrderIds(userId) {
        const me = await this.teamMemberService.findByUserId(userId);
        if (!me)
            return [];
        const sessions = await this.workSessionService.findAll({ teamMemberId: me.id });
        return [...new Set(sessions.filter((s) => s.workOrderId).map((s) => s.workOrderId))];
    }
    async hasWorkedOnWorkOrder(userId, workOrderId) {
        const ids = await this.sessionWorkOrderIds(userId);
        return ids.includes(workOrderId);
    }
    // [Ad-hoc-checkin job-parts visibility fix] Widened to accept EITHER a
    // formal assignment OR a real session on this Work Order -- not just
    // the former. Someone with neither is still rejected exactly as before;
    // this only adds a second, equally real way to legitimately qualify,
    // it doesn't loosen the check in the other direction.
    async assertAssignedToWorkOrder(userId, workOrderId) {
        const ids = await this.assignedWorkOrderIds(userId);
        if (ids.includes(workOrderId))
            return;
        if (await this.hasWorkedOnWorkOrder(userId, workOrderId))
            return;
        throw new common_1.ForbiddenException('You can only act on Job Parts for Work Orders assigned to you or that you have checked in to');
    }
    async findAll(user, workOrderId, technicianReportId, workSessionId) {
        if (await this.canSeeAllJobParts(user.id)) {
            return this.service.findAll({ workOrderId, technicianReportId, workSessionId });
        }
        if (workOrderId) {
            await this.assertAssignedToWorkOrder(user.id, workOrderId);
            return this.service.findAll({ workOrderId, technicianReportId, workSessionId });
        }
        if (technicianReportId) {
            // Report-scoped query, no Work Order to assignment-check against --
            // see the class-level note on the legacy private-report path.
            return this.service.findAll({ technicianReportId, workSessionId });
        }
        // No workOrderId/technicianReportId given -- scope to the caller's own
        // Work Orders (formal assignment OR a real session -- same widened
        // definition as assertAssignedToWorkOrder, so this fallback doesn't
        // stay narrower than the explicit-workOrderId path above) rather than
        // returning every Job Part company-wide, same as the true
        // no-filter-at-all case (still applies the workSessionId narrowing,
        // if one was given).
        const [assignedIds, sessionIds] = await Promise.all([this.assignedWorkOrderIds(user.id), this.sessionWorkOrderIds(user.id)]);
        const ids = [...new Set([...assignedIds, ...sessionIds])];
        return this.service.findAll({ workOrderIds: ids, workSessionId });
    }
    // [Job Parts / Actual Usage] "Work Order summary should show aggregated
    // totals and actual material cost." Registered before the UUID_PARAM
    // route for readability; no actual ordering conflict since UUID_PARAM's
    // regex never matches the literal path segment "summary".
    async summary(user, workOrderId) {
        if (!workOrderId)
            throw new common_1.NotFoundException('workOrderId query param is required');
        if (!(await this.canSeeAllJobParts(user.id))) {
            await this.assertAssignedToWorkOrder(user.id, workOrderId);
        }
        return this.service.summaryForWorkOrder(workOrderId);
    }
    async findOne(id, user) {
        const record = await this.service.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`JobPart ${id} not found`);
        if (!(await this.canSeeAllJobParts(user.id)) && record.workOrderId) {
            await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
        }
        return record;
    }
    async create(dto, user) {
        if (dto.workOrderId && !(await this.canSeeAllJobParts(user.id))) {
            await this.assertAssignedToWorkOrder(user.id, dto.workOrderId);
        }
        // [Session-scoped job parts] Resolved the same way issue()/use()/
        // return() below already resolve "who is the caller, as an employee" --
        // used only to auto-detect an active work session (JobPartService.
        // resolveWorkSessionId()); null (no linked hr.team_members row) is a
        // valid, common caller (e.g. an admin planning ahead) and simply skips
        // auto-detection.
        const me = await this.teamMemberService.findByUserId(user.id);
        return this.service.create(dto, user.id, me?.id ?? null);
    }
    async update(id, dto, user) {
        if (!(await this.canSeeAllJobParts(user.id))) {
            const record = await this.service.findOne(id);
            if (record?.workOrderId)
                await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
        }
        return this.service.update(id, dto);
    }
    async request(id, dto, user) {
        if (!(await this.canSeeAllJobParts(user.id))) {
            const record = await this.service.findOne(id);
            if (record?.workOrderId)
                await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
        }
        return this.service.request(id, dto);
    }
    async issue(id, dto, user) {
        if (!(await this.canSeeAllJobParts(user.id))) {
            const record = await this.service.findOne(id);
            if (record?.workOrderId)
                await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
        }
        return this.service.issue(id, dto, user.id);
    }
    async use(id, dto, user) {
        if (!(await this.canSeeAllJobParts(user.id))) {
            const record = await this.service.findOne(id);
            if (record?.workOrderId)
                await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
        }
        // job_part_usages.user_id (operations.job_part_usages, formerly
        // team_member_id -- PROGRESS_LOG.md v30) is NOT NULL -- this action
        // fundamentally requires a real employee to attribute the usage to,
        // so a caller with no linked employee profile is rejected outright
        // rather than silently allowed through with a missing actor.
        const me = await this.teamMemberService.findByUserId(user.id);
        if (!me)
            throw new common_1.BadRequestException('No employee profile is linked to this user -- cannot record Job Part usage');
        return this.service.use(id, dto, me.id, user.id);
    }
    // [Job Parts / Work-Order-Centric Usage, v31] "Optionally show the
    // attribution" -- the full per-technician usage history behind this
    // row's quantity_used, fetched on demand (an expandable detail), not
    // baked into every findAll()/summary response.
    async usages(id, user) {
        if (!(await this.canSeeAllJobParts(user.id))) {
            const record = await this.service.findOne(id);
            if (record?.workOrderId)
                await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
        }
        return this.service.findUsagesForJobPart(id);
    }
    // [Phase 4 — Work-Order-centric Use Parts view, read-only] Same
    // guard/permission/assignment-scoping as /usages above (identical
    // block, intentionally not refactored into a shared helper for this
    // small addition) -- this route only changes what's returned (the
    // read-model that fills in "Unattributed / Historical Usage" for the
    // pre-v31 legacy rows), never who can call it.
    async usageBreakdown(id, user) {
        if (!(await this.canSeeAllJobParts(user.id))) {
            const record = await this.service.findOne(id);
            if (record?.workOrderId)
                await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
        }
        return this.service.usageBreakdownForJobPart(id);
    }
    async return_(id, dto, user) {
        if (!(await this.canSeeAllJobParts(user.id))) {
            const record = await this.service.findOne(id);
            if (record?.workOrderId)
                await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
        }
        return this.service.return(id, dto, user.id);
    }
    async cancel(id, user) {
        if (!(await this.canSeeAllJobParts(user.id))) {
            const record = await this.service.findOne(id);
            if (record?.workOrderId)
                await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
        }
        return this.service.cancel(id);
    }
    // DB-enforced (operations.protect_job_part_delete): only planned/requested/
    // cancelled rows actually delete -- issued/used/returned come back as a
    // 400 naming the row's status, not a silent success. Elevated-only
    // (inventory.update) -- deletion is more consequential than the
    // create/request/act actions above, and this permission already implies
    // "acts on every Work Order," so no separate assignment check is needed.
    remove(id) {
        return this.service.remove(id);
    }
};
exports.JobPartController = JobPartController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.read'),
    (0, common_1.Get)('warehouses'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], JobPartController.prototype, "listWarehouses", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.read'),
    (0, common_1.Get)(),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)('workOrderId')),
    __param(2, (0, common_1.Query)('technicianReportId')),
    __param(3, (0, common_1.Query)('workSessionId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [user_entity_1.User, String, String, String]),
    __metadata("design:returntype", Promise)
], JobPartController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.read'),
    (0, common_1.Get)('summary'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)('workOrderId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [user_entity_1.User, String]),
    __metadata("design:returntype", Promise)
], JobPartController.prototype, "summary", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.read'),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], JobPartController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.create'),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_job_part_dto_1.CreateJobPartDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], JobPartController.prototype, "create", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.create'),
    (0, common_1.Patch)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_job_part_dto_1.UpdateJobPartDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], JobPartController.prototype, "update", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.create'),
    (0, common_1.Post)(`${UUID_PARAM}/request`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, request_job_part_dto_1.RequestJobPartDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], JobPartController.prototype, "request", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.create'),
    (0, common_1.Post)(`${UUID_PARAM}/issue`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, issue_job_part_dto_1.IssueJobPartDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], JobPartController.prototype, "issue", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.create'),
    (0, common_1.Post)(`${UUID_PARAM}/use`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, use_job_part_dto_1.UseJobPartDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], JobPartController.prototype, "use", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.read'),
    (0, common_1.Get)(`${UUID_PARAM}/usages`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], JobPartController.prototype, "usages", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.read'),
    (0, common_1.Get)(`${UUID_PARAM}/usage-breakdown`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], JobPartController.prototype, "usageBreakdown", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.create'),
    (0, common_1.Post)(`${UUID_PARAM}/return`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, return_job_part_dto_1.ReturnJobPartDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], JobPartController.prototype, "return_", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.create'),
    (0, common_1.Post)(`${UUID_PARAM}/cancel`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], JobPartController.prototype, "cancel", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.update'),
    (0, common_1.Delete)(UUID_PARAM),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], JobPartController.prototype, "remove", null);
exports.JobPartController = JobPartController = __decorate([
    (0, common_1.Controller)('job-parts'),
    __metadata("design:paramtypes", [job_parts_service_1.JobPartService,
        team_members_service_1.TeamMemberService,
        work_assignments_service_1.WorkAssignmentService,
        permissions_service_1.PermissionsService, typeof (_a = typeof warehouses_service_1.WarehousesService !== "undefined" && warehouses_service_1.WarehousesService) === "function" ? _a : Object, work_sessions_service_1.WorkSessionService])
], JobPartController);
