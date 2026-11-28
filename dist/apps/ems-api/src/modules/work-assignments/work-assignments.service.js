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
exports.WorkAssignmentService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const work_assignment_entity_1 = require("./entities/work-assignment.entity");
const work_order_entity_1 = require("../work-orders/entities/work-order.entity");
const db_error_util_1 = require("../../common/db-error.util");
const work_target_util_1 = require("../../common/work-target.util");
let WorkAssignmentService = class WorkAssignmentService {
    constructor(repository, workOrderRepository) {
        this.repository = repository;
        this.workOrderRepository = workOrderRepository;
    }
    async findAll(query = {}) {
        const where = {};
        if (query.teamMemberId)
            where.teamMemberId = query.teamMemberId;
        if (query.projectId)
            where.projectId = query.projectId;
        if (query.workOrderId)
            where.workOrderId = query.workOrderId;
        if (query.scheduledJobId)
            where.scheduledJobId = query.scheduledJobId;
        if (query.taskId)
            where.taskId = query.taskId;
        const assignments = await this.repository.find({ where, order: { assignedAt: 'DESC' } });
        if (!query.excludeCompletedWorkOrders)
            return assignments;
        const workOrderIds = [...new Set(assignments.filter((a) => a.workOrderId).map((a) => a.workOrderId))];
        if (workOrderIds.length === 0)
            return assignments;
        const completedIds = new Set((await this.workOrderRepository.find({
            where: workOrderIds.map((id) => ({ id })),
            select: { id: true, status: true },
        }))
            .filter((w) => w.status === 'completed')
            .map((w) => w.id));
        return assignments.filter((a) => !a.workOrderId || !completedIds.has(a.workOrderId));
    }
    findOne(id) {
        return this.repository.findOne({ where: { id } });
    }
    async create(dto) {
        (0, work_target_util_1.assertExactlyOneWorkTarget)(dto);
        const entity = this.repository.create({
            teamMemberId: dto.teamMemberId,
            projectId: dto.projectId ?? null,
            workOrderId: dto.workOrderId ?? null,
            scheduledJobId: dto.scheduledJobId ?? null,
            taskId: dto.taskId ?? null,
            isPrimary: dto.isPrimary ?? false,
            assignmentRole: dto.assignmentRole ?? null,
            notes: dto.notes ?? null,
            assignedBy: dto.assignedBy ?? null,
        });
        try {
            return await this.repository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    // [Auto-create assignment on ad-hoc check-in] Called from
    // WorkSessionService.checkIn() for the Work Order target only -- see that
    // file's own comment for why Work Order is the sole target this applies
    // to. Raw INSERT ... ON CONFLICT DO NOTHING rather than a check-then-
    // insert: uq_work_assignments_team_member_work_order (migration
    // AutoAssignOnAdHocCheckIn) is the real arbiter, so this is safe even if
    // two check-ins for the same person/Work Order somehow raced (in
    // practice checkIn()'s own one-open-session-per-person guard already
    // makes that near-impossible, but this doesn't rely on that). Marked via
    // the existing free-text `notes` column so an auto-created row stays
    // distinguishable from a deliberately pre-planned one -- no new schema
    // for this alone. Accepts an optional EntityManager so the caller can run
    // this inside its OWN transaction (checkIn() does, alongside the session
    // insert) -- falls back to this service's own repository/manager when
    // called standalone.
    async ensureWorkOrderAssignment(teamMemberId, workOrderId, manager) {
        const runner = manager ?? this.repository.manager;
        try {
            await runner.query(`INSERT INTO hr.work_assignments (user_id, work_order_id, is_primary, notes, assigned_at)
         VALUES ($1, $2, false, 'Auto-created from ad-hoc check-in', now())
         ON CONFLICT DO NOTHING`, [teamMemberId, workOrderId]);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async update(id, dto) {
        try {
            await this.repository.update({ id }, dto);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.findOne(id);
    }
    async remove(id) {
        try {
            await this.repository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.WorkAssignmentService = WorkAssignmentService;
exports.WorkAssignmentService = WorkAssignmentService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(work_assignment_entity_1.WorkAssignment)),
    __param(1, (0, typeorm_1.InjectRepository)(work_order_entity_1.WorkOrder)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository])
], WorkAssignmentService);
