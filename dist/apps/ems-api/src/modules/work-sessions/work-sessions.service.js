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
exports.WorkSessionService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const work_session_entity_1 = require("./entities/work-session.entity");
const work_session_segment_entity_1 = require("./entities/work-session-segment.entity");
const db_error_util_1 = require("../../common/db-error.util");
const work_target_util_1 = require("../../common/work-target.util");
const work_orders_service_1 = require("../work-orders/work-orders.service");
const scheduling_service_1 = require("../work-orders/scheduling/scheduling.service");
const create_work_order_dto_1 = require("../work-orders/dto/create-work-order.dto");
const device_scans_service_1 = require("../device-scans/device-scans.service");
const projects_service_1 = require("../projects/projects.service");
const work_assignments_service_1 = require("../work-assignments/work-assignments.service");
let WorkSessionService = class WorkSessionService {
    constructor(repository, segmentRepository, dataSource, 
    // [§35] Used only to apply the confirmed job status to whichever job
    // the session targets ("update the job status after Job Check-out",
    // now applied in confirmJobStatus() below, not here) -- never for
    // anything else, keeping Work Session ownership of its own table
    // exactly as before.
    workOrderService, scheduledJobService, 
    // [Technician two-layer check-in flow audit/fix] Replaces the removed
    // ClockAttendanceService dependency -- "Check-in: allowed only if the
    // technician has a device_scans row for today ... window_code =
    // 'morning_in' and counted = true." See checkIn() below and
    // DeviceScansService.hasCountedScanToday.
    deviceScansService, 
    // [Selection lists -- item 5] Read-only, to reject Check-in against a
    // completed Project target -- symmetric with the existing completed-
    // Work-Order guard below.
    projectsService, 
    // [Auto-create assignment on ad-hoc check-in] WorkAssignmentModule is
    // already imported into WorkSessionModule (for the controller's own
    // "what is this caller assigned to" use) and already exports
    // WorkAssignmentService -- reused here too, not a second wiring.
    workAssignmentService) {
        this.repository = repository;
        this.segmentRepository = segmentRepository;
        this.dataSource = dataSource;
        this.workOrderService = workOrderService;
        this.scheduledJobService = scheduledJobService;
        this.deviceScansService = deviceScansService;
        this.projectsService = projectsService;
        this.workAssignmentService = workAssignmentService;
    }
    // [Technician two-layer check-in flow audit/fix] The single point every
    // read/mutation below funnels through before returning a WorkSession --
    // see WithCurrentSegmentType's own comment for why this exists. Skips
    // the extra query entirely for an already-closed session (the common
    // case for historical/report-list reads) -- only an OPEN session can
    // have an open segment at all.
    async attachCurrentSegmentType(session) {
        if (session.checkOutAt) {
            return Object.assign(session, { currentSegmentType: null });
        }
        const open = await this.getOpenSegment(session.id);
        return Object.assign(session, { currentSegmentType: open?.segmentType ?? null });
    }
    getOpenSegment(workSessionId) {
        return this.segmentRepository.findOne({ where: { workSessionId, endedAt: (0, typeorm_2.IsNull)() } });
    }
    async findAll(query = {}) {
        const where = {};
        if (query.teamMemberId)
            where.teamMemberId = query.teamMemberId;
        if (query.status)
            where.status = query.status;
        if (query.projectId)
            where.projectId = query.projectId;
        if (query.workOrderId)
            where.workOrderId = query.workOrderId;
        if (query.scheduledJobId)
            where.scheduledJobId = query.scheduledJobId;
        if (query.taskId)
            where.taskId = query.taskId;
        const sessions = await this.repository.find({ where, order: { checkInAt: 'DESC' } });
        return Promise.all(sessions.map((s) => this.attachCurrentSegmentType(s)));
    }
    async findOne(id) {
        const record = await this.repository.findOne({ where: { id } });
        if (!record)
            return null;
        return this.attachCurrentSegmentType(record);
    }
    // idx_work_sessions_one_open_per_employee is the actual authority (a
    // partial unique index on team_member_id WHERE check_out_at IS NULL); this
    // is just a friendlier pre-check for the common case of an employee
    // forgetting they're already checked in somewhere.
    async findActive(teamMemberId) {
        const record = await this.repository.findOne({ where: { teamMemberId, checkOutAt: (0, typeorm_2.IsNull)() } });
        if (!record)
            return null;
        return this.attachCurrentSegmentType(record);
    }
    // [Attendance/technician-report flow redesign, Part 3] "Reports to
    // write": every completed session this technician hasn't documented yet.
    // Scoped to work_order_id IS NOT NULL to match the one flow
    // TechnicianReportService.create() actually supports today (workOrderId
    // is a REQUIRED field on CreateTechnicianReportDto -- "no Scheduled Job
    // branch in this workflow," confirmed live) -- a Project/Task-targeted
    // session could never be turned into a report through the real create()
    // path anyway, so it isn't a "pending report" in any actionable sense.
    // NOT EXISTS against operations.technician_reports.work_session_id is
    // the exact clean check the task called for -- that column's own unique
    // index already guarantees at most one report per session.
    findPendingReports(teamMemberId) {
        return this.repository
            .createQueryBuilder('ws')
            .where('ws.user_id = :teamMemberId', { teamMemberId })
            .andWhere('ws.status = :status', { status: 'completed' })
            .andWhere('ws.check_out_at IS NOT NULL')
            .andWhere('ws.work_order_id IS NOT NULL')
            .andWhere(`NOT EXISTS (SELECT 1 FROM operations.technician_reports tr WHERE tr.work_session_id = ws.id)`)
            .orderBy('ws.check_out_at', 'DESC')
            .getMany();
    }
    // [Attendance/technician-report flow redesign, Part 4] Used only by
    // AutoCloseSessionsTask -- no selfie/GPS evidence (there's none to
    // record; the technician wasn't present for this), checkoutType always
    // 'auto_adjusted', checkOutAt is the CALLER's computed instant (that
    // day's own standard end time), never "now". Deliberately not routed
    // through checkOut()/CheckOutDto -- that path is self-service-shaped
    // (timestamp always "now", no checkoutType override) and this is a
    // system action closing a PAST day.
    async autoCloseSession(id, checkOutAt) {
        try {
            await this.repository.update({ id }, { status: 'completed', checkOutAt, checkoutType: 'auto_adjusted' });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    // [Work Order lifecycle] "A Work Order with status completed can still
    // be checked in" -- the bug this closes. Checked before the attendance/
    // one-open-session preconditions so the more specific "this Work Order
    // is completed" reason is what the caller sees, not a generic
    // conflict. Backend is the source of truth here: the frontend also
    // disables/hides the Check-in action (AssignedWorkPicker/MyWorkPage),
    // but that alone was never enough since nothing stopped a direct API
    // call. Reopening (status back to e.g. in_progress) needs no special
    // handling here -- this always reads the Work Order's CURRENT status,
    // so a reopened one is checkable again immediately.
    async checkIn(dto) {
        (0, work_target_util_1.assertExactlyOneWorkTarget)(dto);
        if (dto.workOrderId) {
            const workOrder = await this.workOrderService.findOne(dto.workOrderId);
            if (workOrder?.status === create_work_order_dto_1.WorkOrderStatus.COMPLETED) {
                throw new common_1.ConflictException(`Work Order ${dto.workOrderId} is completed and cannot accept a new Check-in / Work Session -- move it back to an active status (e.g. in_progress) first.`);
            }
        }
        // [Selection lists -- item 5] Symmetric with the Work Order guard
        // above -- a completed Project can't accept a new Check-in either.
        if (dto.projectId) {
            const project = await this.projectsService.findOne(dto.projectId);
            if (project?.status === 'completed') {
                throw new common_1.ConflictException(`Project ${dto.projectId} is completed and cannot accept a new Check-in / Work Session -- move it back to an active status first.`);
            }
        }
        // [Technician two-layer check-in flow audit/fix] Replaces the former
        // "active Employee Attendance clock-in for today" gate (hr.
        // clock_attendance, the web attendance layer -- now disabled). Layer 1
        // is hr.device_scans instead: a counted morning_in scan for today
        // (Bangkok time), from either the fingerprint device or the mobile app
        // -- Layer-1 rules themselves are unchanged, this only reads them.
        const hasMorningInScan = await this.deviceScansService.hasCountedScanToday(dto.teamMemberId, 'morning_in');
        if (!hasMorningInScan) {
            throw new common_1.ConflictException(`team member ${dto.teamMemberId} needs a counted morning_in attendance scan for today before checking in to a job -- scan in at the fingerprint device or submit today's attendance in the app first`);
        }
        const existingOpen = await this.findActive(dto.teamMemberId);
        if (existingOpen) {
            throw new common_1.ConflictException(`team member ${dto.teamMemberId} already has an open work session (${existingOpen.id}); check out first`);
        }
        const now = new Date();
        const entity = this.repository.create({
            teamMemberId: dto.teamMemberId,
            projectId: dto.projectId ?? null,
            workOrderId: dto.workOrderId ?? null,
            scheduledJobId: dto.scheduledJobId ?? null,
            taskId: dto.taskId ?? null,
            status: 'active',
            checkInAt: now,
            // [§35] "Allow recording immediately or later" -- startNow stamps
            // startedAt at the same instant as check-in; otherwise it stays null
            // until a later POST /work-sessions/:id/start call.
            startedAt: dto.startNow ? now : null,
            checkInSelfieStorageKey: dto.selfieStorageKey ?? null,
            checkInLatitude: dto.latitude?.toString() ?? null,
            checkInLongitude: dto.longitude?.toString() ?? null,
            checkInAccuracy: dto.accuracy?.toString() ?? null,
            notes: dto.notes ?? null,
            createdBy: dto.createdBy,
        });
        try {
            const saved = await this.dataSource.transaction(async (manager) => {
                const saved = await manager.save(entity);
                // [Technician two-layer check-in flow audit/fix] "Check-in creates
                // the work session and its first 'work' segment (started_at =
                // check-in time)" -- same transaction as the session insert above,
                // so a failure here cannot leave a session without its first
                // segment. userId mirrors the session's own teamMemberId (§7:
                // "Segment rows must carry user_id equal to the session's user_id").
                const segmentRepo = manager.withRepository(this.segmentRepository);
                await segmentRepo.save(segmentRepo.create({
                    workSessionId: saved.id,
                    userId: saved.teamMemberId,
                    segmentType: 'work',
                    startedAt: now,
                    createdBy: dto.createdBy,
                }));
                // [Auto-create assignment on ad-hoc check-in] Only Work Order
                // check-ins have an equivalent "who's assigned" concept anywhere in
                // this codebase (confirmed by grep: no controller scopes Project/
                // Scheduled-Job/Task visibility off hr.work_assignments the way
                // work-orders.controller.ts does for Work Orders) -- scoped to
                // dto.workOrderId only, not the other three targets. Idempotent
                // (ON CONFLICT DO NOTHING against uq_work_assignments_team_member_
                // work_order): a technician with a real pre-existing assignment for
                // this Work Order gets no duplicate row and no other side effect --
                // this call is then just a no-op.
                if (dto.workOrderId) {
                    await this.workAssignmentService.ensureWorkOrderAssignment(dto.teamMemberId, dto.workOrderId, manager);
                }
                return saved;
            });
            return this.attachCurrentSegmentType(saved);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async getOrThrow(id) {
        const record = await this.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`WorkSession ${id} not found`);
        return record;
    }
    // [§35] "Record when the technician starts the job. Allow recording
    // immediately or later." -- the "later" path: callable any time while the
    // session is still open, independent of check-in.
    async startJob(id) {
        const current = await this.getOrThrow(id);
        if (current.checkOutAt) {
            throw new common_1.ConflictException(`WorkSession ${id} is already checked out; cannot start the job now`);
        }
        if (current.startedAt) {
            throw new common_1.ConflictException(`WorkSession ${id} already has a recorded job start (${current.startedAt.toISOString()})`);
        }
        try {
            await this.repository.update({ id }, { startedAt: new Date() });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    // [Technician two-layer check-in flow audit/fix] "Check-out ('end of
    // today's work on this job', not 'job finished'): closes whichever
    // segment is open (work or break), sets check_out_at and status
    // 'completed'. It does NOT set job_status_at_checkout at this step." --
    // see confirmJobStatus() for the now-separate step that does.
    //
    // [History] This method used to also write jobStatusAtCheckout and (for
    // a Scheduled-Job target) push dto.jobStatus onto the Scheduled Job
    // directly -- both REMOVED here, moved to confirmJobStatus(). It also
    // used to rely on an AFTER UPDATE trigger on hr.work_sessions
    // (trg_work_sessions_recompute_wo_status / operations.
    // recompute_work_order_status(uuid)) firing automatically off the
    // check_out_at write above to aggregate Work Order status. That trigger
    // and both its functions have been DROPPED from the live database
    // (Background §6 of this round's task: "Work order completion is done
    // manually. Nothing may set a work order to completed automatically from
    // work sessions.") -- the repository.update() below fires nothing of the
    // kind any more; no replacement aggregation is added here or anywhere
    // else in this change, by design.
    async checkOut(id, dto) {
        const current = await this.getOrThrow(id);
        if (current.checkOutAt) {
            throw new common_1.ConflictException(`WorkSession ${id} is already checked out`);
        }
        const now = new Date();
        try {
            await this.dataSource.transaction(async (manager) => {
                const sessionRepo = manager.withRepository(this.repository);
                await sessionRepo.update({ id }, {
                    status: 'completed',
                    checkOutAt: now,
                    checkOutSelfieStorageKey: dto.selfieStorageKey ?? null,
                    checkOutLatitude: dto.latitude?.toString() ?? null,
                    checkOutLongitude: dto.longitude?.toString() ?? null,
                    checkOutAccuracy: dto.accuracy?.toString() ?? null,
                    ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
                });
                // [Technician two-layer check-in flow audit/fix] "closes whichever
                // segment is open (work or break)" -- same transaction as the
                // session update above, so a failure here cannot leave the session
                // closed with a segment still open.
                const segmentRepo = manager.withRepository(this.segmentRepository);
                const openSegment = await segmentRepo.findOne({ where: { workSessionId: id, endedAt: (0, typeorm_2.IsNull)() } });
                if (openSegment) {
                    await segmentRepo.update({ id: openSegment.id }, { endedAt: now });
                }
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    // [Technician two-layer check-in flow audit/fix] "Confirm job status
    // (separate step after check-out): sets job_status_at_checkout ... and
    // only then is the technician report created." Requires the session to
    // already be checked out -- this step never reopens a session.
    async confirmJobStatus(id, dto) {
        const current = await this.getOrThrow(id);
        if (!current.checkOutAt) {
            throw new common_1.ConflictException(`WorkSession ${id} must be checked out before confirming its job status`);
        }
        try {
            await this.repository.update({ id }, { jobStatusAtCheckout: dto.jobStatus });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        // [§35, moved out of checkOut() -- see that method's own comment]
        // Scheduled-Job branch only, applied at the step that now actually
        // carries a job status. The aggregate Work Order status is NOT
        // written here (or anywhere) -- Background §6: Work Order completion
        // is manual only, and the trigger that used to derive it automatically
        // has been dropped, not replaced.
        if (current.scheduledJobId) {
            await this.scheduledJobService.update(current.scheduledJobId, {
                status: dto.jobStatus,
            });
        }
        return this.getOrThrow(id);
    }
    // [Technician two-layer check-in flow audit/fix] "Break: closes the open
    // 'work' segment and opens a 'break' segment. A session on break is
    // still open (it still blocks opening another session) but break time
    // does not count as work time." createdBy is the authenticated caller
    // (controller resolves it, same self-service-or-override rule as
    // check-in/check-out), never trusted from a request body -- there is no
    // body on this endpoint at all.
    async startBreak(id, createdBy) {
        const current = await this.getOrThrow(id);
        if (current.checkOutAt) {
            throw new common_1.ConflictException(`WorkSession ${id} is already checked out`);
        }
        const openSegment = await this.getOpenSegment(id);
        if (!openSegment) {
            throw new common_1.ConflictException(`WorkSession ${id} has no open segment to pause -- this should not happen for a session that is not checked out`);
        }
        if (openSegment.segmentType === 'break') {
            throw new common_1.ConflictException(`WorkSession ${id} is already on break`);
        }
        const now = new Date();
        try {
            await this.dataSource.transaction(async (manager) => {
                const segmentRepo = manager.withRepository(this.segmentRepository);
                await segmentRepo.update({ id: openSegment.id }, { endedAt: now });
                await segmentRepo.save(segmentRepo.create({
                    workSessionId: id,
                    userId: current.teamMemberId,
                    segmentType: 'break',
                    startedAt: now,
                    createdBy,
                }));
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    // [Technician two-layer check-in flow audit/fix] "Resume: closes the
    // open 'break' segment and opens a 'work' segment." Symmetric with
    // startBreak() above.
    async resumeFromBreak(id, createdBy) {
        const current = await this.getOrThrow(id);
        if (current.checkOutAt) {
            throw new common_1.ConflictException(`WorkSession ${id} is already checked out`);
        }
        const openSegment = await this.getOpenSegment(id);
        if (!openSegment) {
            throw new common_1.ConflictException(`WorkSession ${id} has no open segment to resume from -- this should not happen for a session that is not checked out`);
        }
        if (openSegment.segmentType === 'work') {
            throw new common_1.ConflictException(`WorkSession ${id} is not currently on break`);
        }
        const now = new Date();
        try {
            await this.dataSource.transaction(async (manager) => {
                const segmentRepo = manager.withRepository(this.segmentRepository);
                await segmentRepo.update({ id: openSegment.id }, { endedAt: now });
                await segmentRepo.save(segmentRepo.create({
                    workSessionId: id,
                    userId: current.teamMemberId,
                    segmentType: 'work',
                    startedAt: now,
                    createdBy,
                }));
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    async cancel(id) {
        const current = await this.getOrThrow(id);
        if (current.checkOutAt) {
            throw new common_1.ConflictException(`WorkSession ${id} is already closed`);
        }
        try {
            await this.repository.update({ id }, { status: 'cancelled', checkOutAt: new Date() });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    async update(id, dto) {
        await this.getOrThrow(id);
        try {
            await this.repository.update({ id }, dto);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    async remove(id) {
        await this.getOrThrow(id);
        try {
            await this.repository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.WorkSessionService = WorkSessionService;
exports.WorkSessionService = WorkSessionService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(work_session_entity_1.WorkSession)),
    __param(1, (0, typeorm_1.InjectRepository)(work_session_segment_entity_1.WorkSessionSegment)),
    __param(2, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.DataSource,
        work_orders_service_1.WorkOrderService,
        scheduling_service_1.ScheduledJobService,
        device_scans_service_1.DeviceScansService,
        projects_service_1.ProjectsService,
        work_assignments_service_1.WorkAssignmentService])
], WorkSessionService);
