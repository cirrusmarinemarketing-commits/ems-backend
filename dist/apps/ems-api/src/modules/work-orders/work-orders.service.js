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
exports.WorkOrderService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const work_order_entity_1 = require("./entities/work-order.entity");
const create_work_order_dto_1 = require("./dto/create-work-order.dto");
const db_error_util_1 = require("../../common/db-error.util");
const work_session_entity_1 = require("../work-sessions/entities/work-session.entity");
const work_progress_update_entity_1 = require("../work-progress/entities/work-progress-update.entity");
const work_assignment_entity_1 = require("../work-assignments/entities/work-assignment.entity");
const team_member_entity_1 = require("../team-members/entities/team-member.entity");
let WorkOrderService = class WorkOrderService {
    constructor(workOrderRepository, workSessionRepository, workProgressRepository, workAssignmentRepository, teamMemberRepository, dataSource) {
        this.workOrderRepository = workOrderRepository;
        this.workSessionRepository = workSessionRepository;
        this.workProgressRepository = workProgressRepository;
        this.workAssignmentRepository = workAssignmentRepository;
        this.teamMemberRepository = teamMemberRepository;
        this.dataSource = dataSource;
    }
    // [Work Order lifecycle] A completed Work Order's progress is always
    // reported as a hard 100, computed here rather than written as a
    // synthetic hr.work_progress_updates row -- inserting one would need an
    // attributed team_member_id/created_by (both NOT NULL, FK'd to
    // hr.team_members/core.users) that this service has no real actor for on
    // a plain status-only PATCH. Computing it instead means
    // "status = completed" and "progress = 100" can never independently
    // drift out of sync, by construction -- satisfying "the system must not
    // allow status=completed + progress<100" unconditionally, not just at
    // the moment of transition. A non-completed Work Order's progress is
    // still exactly whatever its latest real progress update says
    // (unchanged from before this existed -- there simply was no `progress`
    // field on the API response at all until now).
    async attachProgress(workOrder) {
        if (workOrder.status === create_work_order_dto_1.WorkOrderStatus.COMPLETED) {
            return { ...workOrder, progress: 100 };
        }
        const latest = await this.workProgressRepository.findOne({
            where: { workOrderId: workOrder.id },
            order: { occurredAt: 'DESC' },
        });
        return { ...workOrder, progress: latest?.progressPercent ?? null };
    }
    // Same rule as attachProgress(), batched for findAll() -- one query for
    // every non-completed Work Order's progress updates instead of one query
    // per row.
    async attachProgressToAll(workOrders) {
        const nonCompletedIds = workOrders.filter((w) => w.status !== create_work_order_dto_1.WorkOrderStatus.COMPLETED).map((w) => w.id);
        const latestByWorkOrder = new Map();
        if (nonCompletedIds.length > 0) {
            const updates = await this.workProgressRepository.find({
                where: nonCompletedIds.map((workOrderId) => ({ workOrderId })),
                order: { occurredAt: 'DESC' },
            });
            for (const update of updates) {
                if (!update.workOrderId || latestByWorkOrder.has(update.workOrderId))
                    continue;
                latestByWorkOrder.set(update.workOrderId, update.progressPercent);
            }
        }
        return workOrders.map((w) => ({
            ...w,
            progress: w.status === create_work_order_dto_1.WorkOrderStatus.COMPLETED ? 100 : (latestByWorkOrder.get(w.id) ?? null),
        }));
    }
    // [Multi-technician assignment] Every hr.work_assignments row pointing at
    // this Work Order, resolved to `{id, name}` pairs -- see the
    // WorkOrderWithProgress comment for why this is computed fresh rather
    // than stored.
    async attachTechnicians(workOrder) {
        const assignments = await this.workAssignmentRepository.find({ where: { workOrderId: workOrder.id } });
        if (assignments.length === 0)
            return { ...workOrder, technicians: [] };
        // [Adapt ems-backend to the new core.users schema] isEmployee filter
        // removed -- every row of core.users is a person now.
        const teamMembers = await this.teamMemberRepository.find({
            where: assignments.map((a) => ({ id: a.teamMemberId })),
        });
        const byId = new Map(teamMembers.map((m) => [m.id, m]));
        const technicians = assignments
            .map((a) => byId.get(a.teamMemberId))
            .filter((m) => !!m)
            .map((m) => ({ id: m.id, name: m.name }));
        return { ...workOrder, technicians };
    }
    // Same rule as attachTechnicians(), batched for findAll()/findByIds() --
    // one query for every Work Order's assignments instead of one per row,
    // same pattern as attachProgressToAll() above.
    async attachTechniciansToAll(workOrders) {
        if (workOrders.length === 0)
            return [];
        const assignments = await this.workAssignmentRepository.find({
            where: workOrders.map((w) => ({ workOrderId: w.id })),
        });
        if (assignments.length === 0)
            return workOrders.map((w) => ({ ...w, technicians: [] }));
        const teamMembers = await this.teamMemberRepository.find({
            where: [...new Set(assignments.map((a) => a.teamMemberId))].map((id) => ({ id })),
        });
        const memberById = new Map(teamMembers.map((m) => [m.id, m]));
        const byWorkOrder = new Map();
        for (const a of assignments) {
            if (!a.workOrderId)
                continue;
            const member = memberById.get(a.teamMemberId);
            if (!member)
                continue;
            const list = byWorkOrder.get(a.workOrderId) ?? [];
            list.push({ id: member.id, name: member.name });
            byWorkOrder.set(a.workOrderId, list);
        }
        return workOrders.map((w) => ({ ...w, technicians: byWorkOrder.get(w.id) ?? [] }));
    }
    // [Multi-technician assignment] Reconciles this Work Order's
    // hr.work_assignments rows to EXACTLY `desiredTeamMemberIds` -- adds rows
    // for ids not yet assigned, removes rows for ids no longer desired,
    // leaves an already-matching row untouched. Diffed against the current
    // rows rather than "delete everything, reinsert", specifically so
    // calling this twice with the same set is a true no-op: no duplicate
    // rows (hr.work_assignments has no unique constraint on
    // (team_member_id, work_order_id) -- confirmed by inspecting its real
    // indexes/constraints; enforced here at the application layer instead of
    // a schema change) and no needless churn on an already-assigned
    // technician's `assignedAt`/`id`. Called by WorkOrderController for both
    // create (against an empty existing set, so this is just "insert all")
    // and update (a real reconcile).
    //
    // claude_prompt.txt ("Atomic technician assignment on the new work-order
    // routes"): `manager` is new and optional -- when omitted (every existing
    // caller: WorkOrderController's create()/update(), which both call this
    // with exactly 3 arguments, unchanged), this reads/writes through the
    // same injected `workAssignmentRepository` exactly as before. When
    // `createForProject()`/`updateForProject()` pass one, every read/write
    // here runs inside their transaction instead, so a failure here rolls
    // back the work-order write too.
    async syncTechnicians(workOrderId, desiredTeamMemberIds, actingUserId, manager) {
        const workAssignmentRepo = manager ? manager.getRepository(work_assignment_entity_1.WorkAssignment) : this.workAssignmentRepository;
        const desired = new Set(desiredTeamMemberIds);
        const existing = await workAssignmentRepo.find({ where: { workOrderId } });
        const existingByTeamMember = new Map(existing.map((a) => [a.teamMemberId, a]));
        const toAdd = [...desired].filter((id) => !existingByTeamMember.has(id));
        const toRemove = existing.filter((a) => !desired.has(a.teamMemberId));
        if (toAdd.length > 0) {
            const rows = toAdd.map((teamMemberId) => workAssignmentRepo.create({ teamMemberId, workOrderId, assignedBy: actingUserId }));
            await workAssignmentRepo.save(rows);
        }
        if (toRemove.length > 0) {
            await workAssignmentRepo.delete({ id: (0, typeorm_2.In)(toRemove.map((a) => a.id)) });
        }
    }
    async findAll() {
        const workOrders = await this.workOrderRepository.find({ order: { createdAt: 'DESC' } });
        const withProgress = await this.attachProgressToAll(workOrders);
        return this.attachTechniciansToAll(withProgress);
    }
    async findOne(id) {
        const workOrder = await this.workOrderRepository.findOne({ where: { id } });
        if (!workOrder)
            return null;
        const withProgress = await this.attachProgress(workOrder);
        return this.attachTechnicians(withProgress);
    }
    // [Visibility fix] Used by WorkOrderController.findAll() to scope a
    // non-"see all" caller's list down to exactly the Work Orders their own
    // hr.work_assignments rows point at -- same attachProgress/attachTechnicians
    // treatment as every other read path, and an empty `ids` array
    // short-circuits to `[]` rather than an unbounded `IN ()` (which some
    // drivers reject outright).
    async findByIds(ids) {
        if (ids.length === 0)
            return [];
        const workOrders = await this.workOrderRepository.find({ where: { id: (0, typeorm_2.In)(ids) }, order: { createdAt: 'DESC' } });
        const withProgress = await this.attachProgressToAll(workOrders);
        return this.attachTechniciansToAll(withProgress);
    }
    async create(dto) {
        // technicianIds isn't a WorkOrder column -- WorkOrderController handles
        // it separately via syncTechnicians() once the row (and its real id)
        // exists.
        const { technicianIds: _technicianIds, ...rest } = dto;
        try {
            // actualCost is never set here -- operations.recompute_work_order_
            // actual_cost() maintains it entirely from job_parts; the row is
            // created with the DB's own default (0) and the app only ever reads
            // it back afterward.
            const entity = this.workOrderRepository.create({
                ...rest,
                estimatedHours: rest.estimatedHours?.toString(),
                actualHours: rest.actualHours?.toString(),
                estimatedCost: rest.estimatedCost?.toString(),
            });
            const saved = await this.workOrderRepository.save(entity);
            return { ...(await this.attachProgress(saved)), technicians: [] };
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    // [Work Order lifecycle] "Prevent an inconsistent state such as
    // Work Order = completed + Work Session = still open." Checked BEFORE
    // the update is applied, only when this request is actually setting
    // status to completed (an unrelated PATCH -- e.g. editing notes on an
    // already-completed Work Order -- doesn't re-check, since nothing about
    // its completion is changing). Rejects with a clear 409 rather than
    // silently auto-closing the session -- follows the exact same
    // "reject, don't guess" pattern TechnicianReportService already uses for
    // "you must check out before creating a report" (§17/§40), not a new
    // workflow.
    async update(id, dto) {
        if (dto.status === create_work_order_dto_1.WorkOrderStatus.COMPLETED) {
            const openSession = await this.workSessionRepository.findOne({
                where: { workOrderId: id, checkOutAt: (0, typeorm_2.IsNull)() },
            });
            if (openSession) {
                throw new common_1.ConflictException(`Cannot mark Work Order ${id} as completed while Work Session ${openSession.id} is still open -- check out first.`);
            }
        }
        // technicianIds isn't a WorkOrder column -- WorkOrderController
        // reconciles it separately via syncTechnicians(), same as create().
        const { technicianIds: _technicianIds, ...rest } = dto;
        try {
            // actualCost is never written here either -- see create() above.
            await this.workOrderRepository.update({ id }, {
                ...rest,
                estimatedHours: rest.estimatedHours?.toString(),
                actualHours: rest.actualHours?.toString(),
                estimatedCost: rest.estimatedCost?.toString(),
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.findOne(id);
    }
    // operations.technician_reports.work_order_id is ON DELETE SET NULL, so
    // deleting a work order never orphans a report -- it just clears the
    // reference. operations.job_parts.work_order_id is ON DELETE CASCADE,
    // so any attached job parts are deleted with it.
    async remove(id) {
        try {
            await this.workOrderRepository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    // claude_prompt.txt ("Backend phase 2 of the ship-repair project
    // system"), Part 2, item 2: "GET (list that project's work orders)."
    // New, additive method -- findAll()/findByIds() above are untouched.
    async findByProjectId(projectId) {
        const workOrders = await this.workOrderRepository.find({ where: { projectId }, order: { createdAt: 'DESC' } });
        const withProgress = await this.attachProgressToAll(workOrders);
        return this.attachTechniciansToAll(withProgress);
    }
    // claude_prompt.txt ("Backend phase 2 of the ship-repair project
    // system"), Part 2, item 2: "number comes from the automatic sequence
    // (Part 1 File A(f))... type is always 'other'... do not accept number,
    // type, createdBy, or projectId in the body." Both are set here, never
    // by the caller. number itself is never assigned -- operations.
    // work_orders.number now has a DB-level DEFAULT (the new sequence), so
    // simply omitting it from the INSERT lets the database generate it, the
    // same lesson item-lots.service.ts's own create() already documents for
    // lotNo.
    //
    // claude_prompt.txt ("Atomic technician assignment on the new work-order
    // routes"): the work-order insert and the technician sync now happen in
    // one transaction. If `technicianIds` names a nonexistent user,
    // syncTechnicians()'s own insert fails with a real FK violation
    // (work_assignments_user_id_fkey) -- that failure rolls the whole
    // transaction back (no work-order row left behind) and is caught by the
    // same try/catch -> rethrowDbError every other failure here already
    // goes through, surfacing as a clean 409, not an unwrapped 500. The
    // final read (findOne(), existing/unchanged) happens only after the
    // transaction has committed, so it sees the real generated `number` and
    // the real technician list in one pass -- no separate re-fetch-for-the-
    // number step needed any more.
    async createForProject(input, technicianIds, actingUserId) {
        let savedId;
        try {
            savedId = await this.dataSource.transaction(async (manager) => {
                const workOrderRepo = manager.getRepository(work_order_entity_1.WorkOrder);
                const entity = workOrderRepo.create({
                    title: input.title,
                    description: input.description ?? null,
                    type: create_work_order_dto_1.WorkOrderType.OTHER,
                    workTypeId: input.workTypeId ?? null,
                    priority: input.priority,
                    status: input.status,
                    projectId: input.projectId,
                    scheduleStart: input.scheduleStart,
                    scheduleEnd: input.scheduleEnd,
                    billable: input.billable,
                    notes: input.notes ?? null,
                    createdBy: input.createdBy,
                });
                const saved = await workOrderRepo.save(entity);
                if (technicianIds !== undefined) {
                    await this.syncTechnicians(saved.id, technicianIds, actingUserId, manager);
                }
                return saved.id;
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return (await this.findOne(savedId));
    }
    // claude_prompt.txt ("Backend phase 2 of the ship-repair project
    // system"), Part 2, item 2: same completed-status/open-session guard as
    // update() above, duplicated rather than extracted into a shared
    // private helper -- the task's own hard rule says not to change the
    // behavior of update() or any other existing WorkOrderService method,
    // and refactoring its internals to call a shared helper still means
    // editing its source; a few duplicated lines is the smaller risk.
    // number/type/projectId/createdBy are never touched by this method --
    // not in UpdateWorkOrderForProjectInput's shape at all.
    //
    // claude_prompt.txt ("Atomic technician assignment on the new work-order
    // routes"): same transactional treatment as createForProject() above --
    // the field update and the technician sync either both apply or neither
    // does. The open-session guard still runs BEFORE the transaction starts
    // (unchanged from before), since it's a precondition check, not a write.
    async updateForProject(id, dto, technicianIds, actingUserId) {
        if (dto.status === create_work_order_dto_1.WorkOrderStatus.COMPLETED) {
            const openSession = await this.workSessionRepository.findOne({
                where: { workOrderId: id, checkOutAt: (0, typeorm_2.IsNull)() },
            });
            if (openSession) {
                throw new common_1.ConflictException(`Cannot mark Work Order ${id} as completed while Work Session ${openSession.id} is still open -- check out first.`);
            }
        }
        try {
            await this.dataSource.transaction(async (manager) => {
                const workOrderRepo = manager.getRepository(work_order_entity_1.WorkOrder);
                await workOrderRepo.update({ id }, { ...dto });
                if (technicianIds !== undefined) {
                    await this.syncTechnicians(id, technicianIds, actingUserId, manager);
                }
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.findOne(id);
    }
};
exports.WorkOrderService = WorkOrderService;
exports.WorkOrderService = WorkOrderService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(work_order_entity_1.WorkOrder)),
    __param(1, (0, typeorm_1.InjectRepository)(work_session_entity_1.WorkSession)),
    __param(2, (0, typeorm_1.InjectRepository)(work_progress_update_entity_1.WorkProgressUpdate)),
    __param(3, (0, typeorm_1.InjectRepository)(work_assignment_entity_1.WorkAssignment)),
    __param(4, (0, typeorm_1.InjectRepository)(team_member_entity_1.TeamMember)),
    __param(5, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.DataSource])
], WorkOrderService);
