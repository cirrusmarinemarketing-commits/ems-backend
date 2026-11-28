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
exports.TechnicianReportService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const crypto_1 = require("crypto");
const typeorm_2 = require("typeorm");
const technician_report_entity_1 = require("./entities/technician-report.entity");
const db_error_util_1 = require("../../common/db-error.util");
const attach_user_name_util_1 = require("../../common/attach-user-name.util");
const team_members_service_1 = require("../team-members/team-members.service");
const work_sessions_service_1 = require("../work-sessions/work-sessions.service");
const working_schedules_service_1 = require("../working-schedules/working-schedules.service");
const overtime_constant_1 = require("../../common/overtime.constant");
const bangkok_time_util_1 = require("../../common/bangkok-time.util");
const MUST_CHECK_OUT_FIRST = 'You must check out of the job before creating a Technician Report.';
// [Technician two-layer check-in flow audit/fix] "Confirm job status
// (separate step after check-out) ... and only then is the technician
// report created." A session can be checked out (checkOutAt set) without
// its job status confirmed yet -- that intermediate state must still
// block report creation, distinctly from "never checked out at all".
const MUST_CONFIRM_JOB_STATUS_FIRST = 'You must confirm the job status before creating a Technician Report.';
// [Attendance/technician-report flow redesign, Part 4] Fixed placeholder --
// operations.technician_reports.work_description is NOT NULL, and a real
// technician never supplied one (they never checked out at all).
const AUTO_GENERATED_WORK_DESCRIPTION = 'Auto-generated — technician did not check out; awaiting write-up.';
// [Labor rate] "For now use a standard default rate of 300... this is only
// a temporary standard value; we will make it configurable later." Applied
// unconditionally in create() -- CreateTechnicianReportDto has no
// laborRate field at all, so there is nothing client-supplied to weigh
// against this. Admin/HR can still correct an individual report's rate
// afterwards via update() (technician_reports.update only).
const DEFAULT_LABOR_RATE = 300;
let TechnicianReportService = class TechnicianReportService {
    constructor(technicianReportRepository, 
    // [v16] Used only to derive technicianName from technicianId -- never
    // trusted as client-supplied free text.
    teamMemberService, 
    // [v17] "A technician must NOT be able to create a Technician Report
    // for a Work Order while its current Job Work Session is still open."
    // Used to resolve/validate the completed hr.work_sessions row a report
    // links to -- never to create a new session (that would be a second
    // check-in system, which this task explicitly forbids).
    workSessionService, 
    // [Fix Hours/OT display + real work schedule, this task] B4 (see
    // computeHoursAndOvertime's own comment) removed this dependency in
    // favor of a flat threshold -- reintroduced to resolve the technician's
    // own real, per-employee, effective-dated hr.working_schedules row
    // (hoursPerDay) instead. No circular dependency: WorkingScheduleModule
    // does not import TechnicianReportModule.
    workingScheduleService, dataSource) {
        this.technicianReportRepository = technicianReportRepository;
        this.teamMemberService = teamMemberService;
        this.workSessionService = workSessionService;
        this.workingScheduleService = workingScheduleService;
        this.dataSource = dataSource;
    }
    attachNames(rows) {
        return (0, attach_user_name_util_1.attachUserNames)(this.technicianReportRepository.manager, rows, (r) => r.technicianId, (r, name) => (r.technicianName = name));
    }
    async findAll(technicianId) {
        const rows = await this.technicianReportRepository.find({
            where: technicianId ? { technicianId } : {},
            order: { createdAt: 'DESC' },
        });
        return this.attachNames(rows);
    }
    async findOne(id) {
        const row = await this.technicianReportRepository.findOne({ where: { id } });
        if (!row)
            return null;
        const [withName] = await this.attachNames([row]);
        return withName;
    }
    // [Fix Hours/OT display + real work schedule, this task] B4 (`v`-era)
    // replaced an earlier schedule-based rule with a flat "anything beyond
    // REGULAR_HOURS_PER_DAY (8) counts as overtime" threshold, confirmed at
    // the time to be a real, deliberate behavior change ("the two rules can
    // disagree"). This task reverses that specifically for reports, per the
    // user's own explicit instruction: overtime should compare against the
    // employee's real, configured, per-employee hr.working_schedules row
    // (hoursPerDay, effective-dated -- resolved "as of" the day the work
    // happened, the same findAsOf() resolution payroll already uses for this
    // same table), not a flat number nobody configured. hoursWorked is
    // always the raw, uncapped check-in/check-out difference -- overtime is
    // the excess over standard, never a replacement for the raw total.
    // Confirmed live (Stage 1): real schedules exist for every current real
    // employee, mostly 8h/day but NOT uniformly -- Suchada Meesuk is
    // genuinely configured at 4h/day, so a flat-8 threshold was undercounting
    // her overtime specifically. Falls back to REGULAR_HOURS_PER_DAY only
    // when no technicianId is resolvable or no schedule row exists as of
    // that date (a real employee should always have one; this is a
    // degraded-input guard, not the intended path -- not inventing a
    // company policy, just not hard-failing report creation over missing HR
    // setup this task wasn't asked to enforce).
    async computeHoursAndOvertime(technicianId, startTime, endTime) {
        const hoursWorked = Math.max(0, (endTime.getTime() - startTime.getTime()) / 3_600_000);
        const schedule = technicianId ? await this.workingScheduleService.findAsOf(technicianId, (0, bangkok_time_util_1.toBangkokDateKey)(startTime)) : null;
        const standardHoursForThatDay = schedule ? Number(schedule.hoursPerDay) : overtime_constant_1.REGULAR_HOURS_PER_DAY;
        const overtimeHours = Math.max(0, hoursWorked - standardHoursForThatDay);
        return { hoursWorked, overtimeHours };
    }
    // [v17 -- Multi-session Job Workflow] "1 Work Order can have MANY Work
    // Sessions... each session can have its own report... use the latest
    // relevant completed session, don't silently use an arbitrary one."
    //
    // Given an explicit workSessionId (the checkout-nudge preset, or an
    // admin edit): that exact session is validated and must already be
    // closed. Given none (a technician manually opening "New Report" and
    // picking a Work Order they may have worked several separate sessions
    // on): searches this technician's OWN sessions for that Work Order,
    // latest first (WorkSessionService.findAll's own ordering), and returns
    // the first CLOSED one that does not already have a report -- so
    // repeatedly clicking "New Report" on the same Work Order walks through
    // Session 3, then (once reported) Session 2, then Session 1, exactly
    // matching "each session can have its own report," never silently
    // reusing one already claimed and never an arbitrary older one when a
    // newer reportable one exists.
    async resolveSessionForReport(technicianId, workOrderId, workSessionId) {
        if (workSessionId) {
            const session = await this.workSessionService.findOne(workSessionId);
            if (!session)
                throw new common_1.NotFoundException(`WorkSession ${workSessionId} not found`);
            if (session.teamMemberId !== technicianId) {
                throw new common_1.ForbiddenException(`WorkSession ${workSessionId} does not belong to this technician`);
            }
            if (session.workOrderId !== workOrderId) {
                throw new common_1.BadRequestException(`WorkSession ${workSessionId} is not linked to Work Order ${workOrderId}`);
            }
            if (!session.checkOutAt) {
                throw new common_1.ConflictException(MUST_CHECK_OUT_FIRST);
            }
            // [Technician two-layer check-in flow audit/fix] Checked out is no
            // longer sufficient by itself -- "only then [after job status is
            // confirmed] is the technician report created."
            if (!session.jobStatusAtCheckout) {
                throw new common_1.ConflictException(MUST_CONFIRM_JOB_STATUS_FIRST);
            }
            return session;
        }
        const sessions = await this.workSessionService.findAll({ teamMemberId: technicianId, workOrderId });
        // [v17] "If the technician is currently inside an OPEN Work Session:
        // reject report creation" -- checked BEFORE searching for an older,
        // already-reportable closed session. An open session on this Work
        // Order always blocks auto-resolved creation outright, even if an
        // older closed-and-unreported session also exists; naming that older
        // session explicitly via workSessionId is a separate, deliberate
        // request and isn't affected by this check (see the branch above).
        if (sessions.some((s) => !s.checkOutAt)) {
            throw new common_1.ConflictException(MUST_CHECK_OUT_FIRST);
        }
        const closedSessions = sessions.filter((s) => !!s.checkOutAt);
        if (closedSessions.length === 0) {
            throw new common_1.ConflictException(MUST_CHECK_OUT_FIRST);
        }
        // [Technician two-layer check-in flow audit/fix] Same additional gate
        // as the explicit-workSessionId branch above, applied before searching
        // for an unreported candidate -- a closed-but-unconfirmed session is
        // not yet reportable, even if it would otherwise be the latest one.
        const confirmedSessions = closedSessions.filter((s) => !!s.jobStatusAtCheckout);
        if (confirmedSessions.length === 0) {
            throw new common_1.ConflictException(MUST_CONFIRM_JOB_STATUS_FIRST);
        }
        for (const candidate of confirmedSessions) {
            const existingReport = await this.technicianReportRepository.findOne({ where: { workSessionId: candidate.id } });
            if (!existingReport)
                return candidate;
        }
        throw new common_1.ConflictException('Every completed Work Session for this Work Order already has a Technician Report.');
    }
    // "Do not create duplicate reports accidentally for the same completed
    // session unless the existing business rules explicitly allow it" --
    // none do, so this is a hard reject, not a silent second report.
    async assertNoExistingReportForSession(sessionId, excludeReportId) {
        const existing = await this.technicianReportRepository.findOne({ where: { workSessionId: sessionId } });
        if (existing && existing.id !== excludeReportId) {
            throw new common_1.ConflictException(`A Technician Report already exists for this completed Work Session (${existing.id})`);
        }
    }
    // [Office-employee report flow] Today's hr.attendance_records row for
    // this employee (check_in_at/check_out_at, the DERIVED daily summary a
    // clock-in/out event already keeps in sync -- v75) -- the office path's
    // equivalent of the Work-Order path's "resolve the completed Work
    // Session." Bangkok-day-keyed, same convention every other
    // day-boundary check in this codebase already uses (toBangkokDateKey,
    // WorkingScheduleService.findAsOf, ClockAttendanceService throughout).
    async resolveTodaysAttendanceWindow(employeeId) {
        const rows = await this.dataSource.query(`SELECT check_in_at, check_out_at FROM hr.attendance_records WHERE employee_id = $1 AND date = $2`, [employeeId, (0, bangkok_time_util_1.toBangkokDateKey)(new Date())]);
        if (rows.length === 0 || !rows[0].check_in_at || !rows[0].check_out_at) {
            throw new common_1.ConflictException('You must clock in and clock out for today before filing a report for it.');
        }
        return { checkInAt: rows[0].check_in_at, checkOutAt: rows[0].check_out_at };
    }
    // [Office reports as Daily Task Reports] A free-standing daily activity
    // summary -- NOT a lighter-weight field report. No Project, no Work
    // Order, no Job Work Session (office work has none of the physical/
    // material-handling concepts a session exists to record), and none of
    // the billing/field-work-shaped numbers a field report carries (workType,
    // laborRate, location -- left NULL on this row). Start/End Time still
    // come from that attendance window (optionally overridden by the caller,
    // "editable," per the task) -- "when you worked today" stays meaningful
    // even with no Project attached, it's just no longer tied to billing.
    // [Restore Hours/OT, this task] hoursWorked/overtimeHours ARE computed
    // and stored here, same as before `v101` -- "how long someone actually
    // worked today" is legitimate to track for anyone regardless of role,
    // unlike labor RATE (which only makes sense once you also have a
    // billable Project/Work Order to apply it to, and stays null). Don't
    // conflate the two: this is hours, not cost -- computeHoursAndOvertime()
    // reused unchanged, same attendance-window source as the Start/End Time
    // above. The only precondition left is the one `v98` already built: a
    // real same-day hr.attendance_records clock-in/out -- sufficient proof
    // this is a legitimate report tied to a real day worked, without needing
    // a Project to anchor it to. projectId/workOrderId/workSessionId are all
    // left null on the resulting row; Job Parts can never attach to it
    // (nothing to set work_session_id to), so the submit-lock guard has
    // nothing to apply to here either.
    async createOfficeReport(technicianId, createdBy, dto) {
        const technician = await this.teamMemberService.findOne(technicianId);
        if (!technician)
            throw new common_1.NotFoundException(`team member ${technicianId} not found`);
        // [Restore access_scope, make it editable, add profile photo upload,
        // claude_prompt.txt] Restored verbatim (decision 1: "do not redesign
        // it"), ported from dist/.../technician-reports.service.js (pre-v45,
        // Oct 21) -- v45's own removal is reverted. A field_only account can't
        // route around the real Work-Session precondition via the office
        // path. hybrid accepts either path, office_only is exactly what this
        // branch is for.
        if (technician.accessScope === 'field_only') {
            throw new common_1.ForbiddenException(`${technician.name}'s access scope is field_only -- a field account creates a Technician Report from a completed Work Session (workOrderId), not the office report flow`);
        }
        const attendance = await this.resolveTodaysAttendanceWindow(technicianId);
        const startTime = dto.startTime ? new Date(dto.startTime) : attendance.checkInAt;
        const endTime = dto.endTime ? new Date(dto.endTime) : attendance.checkOutAt;
        const { hoursWorked, overtimeHours } = await this.computeHoursAndOvertime(technicianId, startTime, endTime);
        const id = (0, crypto_1.randomUUID)();
        try {
            const entity = this.technicianReportRepository.create({
                reportKind: 'office',
                projectId: null,
                workOrderId: null,
                workSessionId: null,
                invoiceId: dto.invoiceId,
                externalInvoiceReference: dto.externalInvoiceReference,
                workDescription: dto.workDescription,
                workType: null,
                location: null,
                customerName: dto.customerName,
                status: dto.status,
                id,
                reportNumber: id,
                technicianId,
                date: new Date(),
                startTime,
                endTime,
                hoursWorked: hoursWorked.toFixed(2),
                overtimeHours: overtimeHours.toFixed(2),
                laborRate: null,
                photos: [],
                createdBy,
            });
            const saved = await this.technicianReportRepository.save(entity);
            const [withName] = await this.attachNames([saved]);
            return withName;
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    // technicianId/createdBy come from the authenticated caller
    // (TechnicianReportController), never from the request body -- "backend
    // security is the source of truth," not client-supplied identity.
    //
    // [Office reports as Daily Task Reports] `workOrderId` present means the
    // field/Work-Order path (unchanged below); absent means the office/
    // Daily-Task-Report path (createOfficeReport, above) -- that one field is
    // now the ONLY discriminator, since an office report no longer targets
    // anything (no more `projectId` to also check for -- see this DTO's own
    // comment). startTime/endTime are REJECTED outright on the Work-Order
    // path (v17's "a technician never gets to type these directly" rule
    // still holds -- this isn't a silent ignore, a client sending them
    // alongside workOrderId gets a clear 400) -- they're office-path-only
    // fields. workType is likewise required explicitly here (rather than via
    // the DTO's own `@IsEnum`, now optional there to let the office path omit
    // it) -- a field report always has one, so this preserves that guarantee
    // without re-imposing it on the office path.
    async create(technicianId, createdBy, dto) {
        if (!dto.workOrderId) {
            return this.createOfficeReport(technicianId, createdBy, dto);
        }
        if (dto.startTime || dto.endTime) {
            throw new common_1.BadRequestException('startTime/endTime cannot be set directly for a Work Order report -- they are always derived from the linked Work Session');
        }
        if (!dto.workType) {
            throw new common_1.BadRequestException('workType is required for a Work Order report');
        }
        const technician = await this.teamMemberService.findOne(technicianId);
        if (!technician)
            throw new common_1.NotFoundException(`team member ${technicianId} not found`);
        // [Restore access_scope...] The mirror image of the office branch's
        // own check above -- an office_only account has no real Work Session
        // data to anchor this path to (they don't check in/out of Work Orders
        // at all), so even if one somehow got this far, reject with a message
        // that says why rather than falling through to
        // resolveSessionForReport()'s own "no completed session" error, which
        // would be technically true but wouldn't explain the real reason.
        // Restored verbatim from the pre-v45 dist source, same as above.
        if (technician.accessScope === 'office_only') {
            throw new common_1.ForbiddenException(`${technician.name}'s access scope is office_only -- an office account creates a Technician Report from the office report flow (projectId), not a Work Order`);
        }
        const session = await this.resolveSessionForReport(technicianId, dto.workOrderId, dto.workSessionId);
        await this.assertNoExistingReportForSession(session.id);
        const startTime = session.startedAt ?? session.checkInAt;
        const endTime = session.checkOutAt;
        const { hoursWorked, overtimeHours } = await this.computeHoursAndOvertime(technicianId, startTime, endTime);
        // [Technician Report automatic fields] id is generated up front (rather
        // than left to the column default) so reportNumber can be set equal to
        // it in the very same insert -- "use the existing Technician Report
        // UUID id as the report identifier."
        const id = (0, crypto_1.randomUUID)();
        try {
            const entity = this.technicianReportRepository.create({
                ...dto,
                reportKind: 'field',
                id,
                reportNumber: id,
                technicianId,
                workSessionId: session.id,
                date: new Date(),
                startTime,
                endTime,
                hoursWorked: hoursWorked.toFixed(2),
                overtimeHours: overtimeHours.toFixed(2),
                laborRate: DEFAULT_LABOR_RATE.toFixed(2),
                photos: dto.photos ?? [],
                createdBy,
            });
            const saved = await this.technicianReportRepository.save(entity);
            const [withName] = await this.attachNames([saved]);
            return withName;
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    // [Attendance/technician-report flow redesign, Part 4] Used only by
    // AutoCloseSessionsTask, against a session it JUST auto-closed itself
    // (checkOutAt is already set by the time this runs). Reuses
    // computeHoursAndOvertime/DEFAULT_LABOR_RATE/the same id-doubles-as-
    // reportNumber convention create() already established, rather than
    // re-deriving any of it -- the only real differences are the fixed
    // placeholder content and auto_generated=true. No resolveSessionForReport
    // call: the session is already known and already validated (it's the
    // one this job itself just closed), so re-searching for "the latest
    // reportable session" would be redundant and could theoretically resolve
    // a DIFFERENT session than the one actually being closed.
    //
    // actorId: there is no authenticated caller for a system-triggered job --
    // attributed to the same dev-admin id this project's other migration-
    // /system-driven writes already use (see PROGRESS_LOG.md).
    async createAutoGeneratedReportForSession(session, actorId) {
        if (!session.workOrderId) {
            throw new common_1.BadRequestException(`WorkSession ${session.id} has no workOrderId -- auto-generated reports are only supported for Work-Order-targeted sessions, matching the one flow create() itself supports`);
        }
        if (!session.checkOutAt) {
            throw new common_1.BadRequestException(`WorkSession ${session.id} has no checkOutAt yet -- close it before generating its report`);
        }
        await this.assertNoExistingReportForSession(session.id);
        const technician = await this.teamMemberService.findOne(session.teamMemberId);
        if (!technician)
            throw new common_1.NotFoundException(`team member ${session.teamMemberId} not found`);
        const startTime = session.startedAt ?? session.checkInAt;
        const endTime = session.checkOutAt;
        const { hoursWorked, overtimeHours } = await this.computeHoursAndOvertime(session.teamMemberId, startTime, endTime);
        const id = (0, crypto_1.randomUUID)();
        try {
            const entity = this.technicianReportRepository.create({
                reportKind: 'field',
                id,
                reportNumber: id,
                technicianId: session.teamMemberId,
                workOrderId: session.workOrderId,
                workSessionId: session.id,
                date: new Date(),
                workDescription: AUTO_GENERATED_WORK_DESCRIPTION,
                workType: 'other',
                startTime,
                endTime,
                hoursWorked: hoursWorked.toFixed(2),
                overtimeHours: overtimeHours.toFixed(2),
                laborRate: DEFAULT_LABOR_RATE.toFixed(2),
                photos: [],
                status: 'draft',
                autoGenerated: true,
                createdBy: actorId,
            });
            const saved = await this.technicianReportRepository.save(entity);
            const [withName] = await this.attachNames([saved]);
            return withName;
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async update(id, dto) {
        const current = await this.findOne(id);
        if (!current)
            return null;
        // [One user column per person link, pass 2 -- v31] technicianName no
        // longer resolved/written here -- technician_name is dropped; a changed
        // technicianId still needs validating, though, so the existence check
        // stays.
        if (dto.technicianId) {
            const technician = await this.teamMemberService.findOne(dto.technicianId);
            if (!technician)
                throw new common_1.NotFoundException(`team member ${dto.technicianId} not found`);
        }
        // [v17] "Do not allow an Admin/HR UI change to break the relationship
        // with the original Work Session unless there is already a legitimate
        // use case." Re-relinking to a DIFFERENT session is still allowed (an
        // admin correcting a mislinked report), but the new session must be
        // this report's technician's own, closed, and not already claimed by
        // another report -- the exact same rule create() enforces.
        if (dto.workSessionId && dto.workSessionId !== current.workSessionId) {
            const technicianId = dto.technicianId ?? current.technicianId;
            if (!technicianId)
                throw new common_1.BadRequestException('Cannot link a Work Session without a known technicianId');
            const workOrderId = dto.workOrderId ?? current.workOrderId;
            if (!workOrderId)
                throw new common_1.BadRequestException('Cannot link a Work Session without a Work Order');
            await this.resolveSessionForReport(technicianId, workOrderId, dto.workSessionId);
            await this.assertNoExistingReportForSession(dto.workSessionId, id);
        }
        let hoursWorked;
        let overtimeHours;
        if (dto.startTime || dto.endTime) {
            const startTime = dto.startTime ? new Date(dto.startTime) : current.startTime;
            const endTime = dto.endTime ? new Date(dto.endTime) : current.endTime;
            const computed = await this.computeHoursAndOvertime(dto.technicianId ?? current.technicianId, startTime, endTime);
            hoursWorked = computed.hoursWorked.toFixed(2);
            overtimeHours = computed.overtimeHours.toFixed(2);
        }
        try {
            await this.technicianReportRepository.update({ id }, {
                ...dto,
                ...(dto.startTime !== undefined ? { startTime: new Date(dto.startTime) } : {}),
                ...(dto.endTime !== undefined ? { endTime: new Date(dto.endTime) } : {}),
                ...(hoursWorked !== undefined ? { hoursWorked } : {}),
                ...(overtimeHours !== undefined ? { overtimeHours } : {}),
                laborRate: dto.laborRate?.toString(),
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.findOne(id);
    }
    // operations.job_parts.technician_report_id is ON DELETE CASCADE, so any
    // attached job parts are deleted along with the report.
    async remove(id) {
        try {
            await this.technicianReportRepository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.TechnicianReportService = TechnicianReportService;
exports.TechnicianReportService = TechnicianReportService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(technician_report_entity_1.TechnicianReport)),
    __param(4, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        team_members_service_1.TeamMemberService,
        work_sessions_service_1.WorkSessionService,
        working_schedules_service_1.WorkingScheduleService,
        typeorm_2.DataSource])
], TechnicianReportService);
