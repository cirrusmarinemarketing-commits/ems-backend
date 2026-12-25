import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, FindOptionsWhere, IsNull, Repository } from 'typeorm';
import { WorkSession } from './entities/work-session.entity';
import { WorkSessionSegment } from './entities/work-session-segment.entity';
import { CheckInDto } from './dto/check-in.dto';
import { CheckOutDto } from './dto/check-out.dto';
import { ConfirmJobStatusDto } from './dto/confirm-job-status.dto';
import { UpdateWorkSessionDto } from './dto/update-work-session.dto';
import { rethrowDbError } from '../../common/db-error.util';
import { attachWorkOrderJobCodes } from '../../common/attach-work-order-job-code.util';
import { assertExactlyOneWorkTarget } from '../../common/work-target.util';
import { bangkokDateBounds, toBangkokDateKey } from '../../common/bangkok-time.util';
import { WorkOrderService } from '../work-orders/work-orders.service';
import { ScheduledJobService } from '../work-orders/scheduling/scheduling.service';
import { WorkOrderStatus } from '../work-orders/dto/create-work-order.dto';
import { UpdateScheduledJobDto } from '../work-orders/scheduling/dto/update-scheduled-job.dto';
import { DeviceScansService } from '../device-scans/device-scans.service';
import { ProjectsService } from '../projects/projects.service';
import { WorkAssignmentService } from '../work-assignments/work-assignments.service';

// [Technician two-layer check-in flow audit/fix] `currentSegmentType`
// ('work' | 'break' | null) is attached to every WorkSession this service
// returns (findOne/findAll/findActive and every mutation below, all of
// which funnel through getOrThrow -> attachCurrentSegmentType) -- not a DB
// column, not part of the WorkSession entity, just a plain extra property
// on the returned object (serialized as JSON like any other). "derive 'on
// break' from the open segment returned by the backend" (claude_prompt.txt
// Part B) needed SOME real signal to replace the removed
// jobStatusAtCheckout === 'on_break' hack; this is that signal. null for a
// closed session, or an open one with no segment rows yet (shouldn't
// happen for any session created after this change, but older/degraded
// data is possible).

export interface FindWorkSessionsQuery {
  userId?: string;
  status?: string;
  projectId?: string;
  workOrderId?: string;
  scheduledJobId?: string;
  taskId?: string;
}

@Injectable()
export class WorkSessionService {
  constructor(
    @InjectRepository(WorkSession)
    private readonly repository: Repository<WorkSession>,
    @InjectRepository(WorkSessionSegment)
    private readonly segmentRepository: Repository<WorkSessionSegment>,
    // [Auto-create assignment on ad-hoc check-in] Used only so checkIn() can
    // run the session insert and the assignment auto-create in one real DB
    // transaction (same "raw parameterized query via a transaction manager"
    // pattern JobPartService's issue() already established) -- not used for
    // any other method here.
    @InjectDataSource()
    private readonly dataSource: DataSource,
    // [§35] Used only to apply the confirmed job status to whichever job
    // the session targets ("update the job status after Job Check-out",
    // now applied in confirmJobStatus() below, not here) -- never for
    // anything else, keeping Work Session ownership of its own table
    // exactly as before.
    private readonly workOrderService: WorkOrderService,
    private readonly scheduledJobService: ScheduledJobService,
    // [Technician two-layer check-in flow audit/fix] Replaces the removed
    // ClockAttendanceService dependency -- "Check-in: allowed only if the
    // technician has a device_scans row for today ... window_code =
    // 'morning_in' and counted = true." See checkIn() below and
    // DeviceScansService.hasCountedScanToday.
    private readonly deviceScansService: DeviceScansService,
    // [Selection lists -- item 5] Read-only, to reject Check-in against a
    // completed Project target -- symmetric with the existing completed-
    // Work-Order guard below.
    private readonly projectsService: ProjectsService,
    // [Auto-create assignment on ad-hoc check-in] WorkAssignmentModule is
    // already imported into WorkSessionModule (for the controller's own
    // "what is this caller assigned to" use) and already exports
    // WorkAssignmentService -- reused here too, not a second wiring.
    private readonly workAssignmentService: WorkAssignmentService,
  ) {}

  // [Technician two-layer check-in flow audit/fix] The single point every
  // read/mutation below funnels through before returning a WorkSession --
  // see WithCurrentSegmentType's own comment for why this exists. Skips
  // the extra query entirely for an already-closed session (the common
  // case for historical/report-list reads) -- only an OPEN session can
  // have an open segment at all.
  private async attachCurrentSegmentType(session: WorkSession): Promise<WorkSession> {
    if (session.checkOutAt) {
      return Object.assign(session, { currentSegmentType: null as 'work' | 'break' | null });
    }
    const open = await this.getOpenSegment(session.id);
    return Object.assign(session, { currentSegmentType: open?.segmentType ?? null });
  }

  // Adds `jobCode` of the session's Work Order (null for other targets).
  private withJobCodes(sessions: WorkSession[]): Promise<WorkSession[]> {
    return attachWorkOrderJobCodes(this.repository.manager, sessions);
  }

  private getOpenSegment(workSessionId: string): Promise<WorkSessionSegment | null> {
    return this.segmentRepository.findOne({ where: { workSessionId, endedAt: IsNull() } });
  }

  async findAll(query: FindWorkSessionsQuery = {}): Promise<WorkSession[]> {
    const where: FindOptionsWhere<WorkSession> = {};
    if (query.userId) where.userId = query.userId;
    if (query.status) where.status = query.status;
    if (query.projectId) where.projectId = query.projectId;
    if (query.workOrderId) where.workOrderId = query.workOrderId;
    if (query.scheduledJobId) where.scheduledJobId = query.scheduledJobId;
    if (query.taskId) where.taskId = query.taskId;
    const sessions = await this.repository.find({ where, order: { checkInAt: 'DESC' } });
    return this.withJobCodes(await Promise.all(sessions.map((s) => this.attachCurrentSegmentType(s))));
  }

  async findOne(id: string): Promise<WorkSession | null> {
    const record = await this.repository.findOne({ where: { id } });
    if (!record) return null;
    const [withCode] = await this.withJobCodes([await this.attachCurrentSegmentType(record)]);
    return withCode;
  }

  // Every open session of this user (a technician may work several targets
  // at once), latest check-in first.
  async findActive(userId: string): Promise<WorkSession[]> {
    const records = await this.repository.find({ where: { userId, checkOutAt: IsNull() }, order: { checkInAt: 'DESC' } });
    return this.withJobCodes(await Promise.all(records.map((r) => this.attachCurrentSegmentType(r))));
  }

  // Sessions this user checked in to today (Bangkok calendar day), open or
  // closed, latest check-in first.
  async findToday(userId: string): Promise<WorkSession[]> {
    const { start, end } = bangkokDateBounds(toBangkokDateKey(new Date()));
    const records = await this.repository.find({ where: { userId, checkInAt: Between(start, end) }, order: { checkInAt: 'DESC' } });
    return this.withJobCodes(await Promise.all(records.map((r) => this.attachCurrentSegmentType(r))));
  }

  // idx_work_sessions_one_open_per_target is the actual authority (a partial
  // unique index on user + target WHERE check_out_at IS NULL); this is just a
  // friendlier pre-check for checking in twice to the same target.
  private findOpenForTarget(userId: string, dto: CheckInDto): Promise<WorkSession | null> {
    const where: FindOptionsWhere<WorkSession> = { userId, checkOutAt: IsNull() };
    if (dto.projectId) where.projectId = dto.projectId;
    if (dto.workOrderId) where.workOrderId = dto.workOrderId;
    if (dto.scheduledJobId) where.scheduledJobId = dto.scheduledJobId;
    if (dto.taskId) where.taskId = dto.taskId;
    return this.repository.findOne({ where });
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
  async findPendingReports(userId: string): Promise<WorkSession[]> {
    const sessions = await this.repository
      .createQueryBuilder('ws')
      .where('ws.user_id = :userId', { userId })
      .andWhere('ws.status = :status', { status: 'completed' })
      .andWhere('ws.check_out_at IS NOT NULL')
      .andWhere('ws.work_order_id IS NOT NULL')
      .andWhere(
        `NOT EXISTS (SELECT 1 FROM operations.technician_reports tr WHERE tr.work_session_id = ws.id)`,
      )
      .orderBy('ws.check_out_at', 'DESC')
      .getMany();
    return this.withJobCodes(sessions);
  }

  // [Attendance/technician-report flow redesign, Part 4] Used only by
  // AutoCloseSessionsTask -- no selfie/GPS evidence (there's none to
  // record; the technician wasn't present for this), checkoutType always
  // 'auto_adjusted', checkOutAt is the CALLER's computed instant (that
  // day's own standard end time), never "now". Deliberately not routed
  // through checkOut()/CheckOutDto -- that path is self-service-shaped
  // (timestamp always "now", no checkoutType override) and this is a
  // system action closing a PAST day.
  async autoCloseSession(id: string, checkOutAt: Date): Promise<WorkSession> {
    try {
      await this.repository.update(
        { id },
        { status: 'completed', checkOutAt, checkoutType: 'auto_adjusted' },
      );
    } catch (err) {
      rethrowDbError(err);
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
  // [Work Sessions Identity Refactoring, claude_prompt.txt] `userId` and
  // `createdBy` are now resolved by the controller from the authenticated
  // JWT user (or, for an elevated override caller, from dto.userId) --
  // never trusted from a client-supplied identity field on the request
  // body at all; CheckInDto.createdBy never existed either.
  async checkIn(dto: CheckInDto, userId: string, createdBy: string): Promise<WorkSession> {
    assertExactlyOneWorkTarget(dto);
    if (dto.workOrderId) {
      const workOrder = await this.workOrderService.findOne(dto.workOrderId);
      if (workOrder?.status === WorkOrderStatus.COMPLETED) {
        throw new ConflictException(
          `Work Order ${dto.workOrderId} is completed and cannot accept a new Check-in / Work Session -- move it back to an active status (e.g. in_progress) first.`,
        );
      }
    }
    // [Selection lists -- item 5] Symmetric with the Work Order guard
    // above -- a completed Project can't accept a new Check-in either.
    if (dto.projectId) {
      const project = await this.projectsService.findOne(dto.projectId);
      if (project?.status === 'completed') {
        throw new ConflictException(
          `Project ${dto.projectId} is completed and cannot accept a new Check-in / Work Session -- move it back to an active status first.`,
        );
      }
    }
    // [Technician two-layer check-in flow audit/fix] Replaces the former
    // "active Employee Attendance clock-in for today" gate (hr.
    // clock_attendance, the web attendance layer -- now disabled). Layer 1
    // is hr.device_scans instead: a counted morning_in scan for today
    // (Bangkok time), from either the fingerprint device or the mobile app
    // -- Layer-1 rules themselves are unchanged, this only reads them.
    const hasMorningInScan = await this.deviceScansService.hasCountedScanToday(userId, 'morning_in');
    if (!hasMorningInScan) {
      throw new ConflictException(
        `user ${userId} needs a counted morning_in attendance scan for today before checking in to a job -- scan in at the fingerprint device or submit today's attendance in the app first`,
      );
    }
    const existingOpen = await this.findOpenForTarget(userId, dto);
    if (existingOpen) {
      throw new ConflictException(
        `user ${userId} already has an open work session (${existingOpen.id}) for this target; check out of it first`,
      );
    }
    const now = new Date();
    const entity = this.repository.create({
      userId,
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
      createdBy,
    });
    try {
      const saved = await this.dataSource.transaction(async (manager) => {
        const saved = await manager.save(entity);
        // [Technician two-layer check-in flow audit/fix] "Check-in creates
        // the work session and its first 'work' segment (started_at =
        // check-in time)" -- same transaction as the session insert above,
        // so a failure here cannot leave a session without its first
        // segment. userId mirrors the session's own userId (§7:
        // "Segment rows must carry user_id equal to the session's user_id").
        const segmentRepo = manager.withRepository(this.segmentRepository);
        await segmentRepo.save(
          segmentRepo.create({
            workSessionId: saved.id,
            userId: saved.userId,
            segmentType: 'work',
            startedAt: now,
            createdBy,
          }),
        );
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
          await this.workAssignmentService.ensureWorkOrderAssignment(userId, dto.workOrderId, manager);
        }
        return saved;
      });
      const [withCode] = await this.withJobCodes([await this.attachCurrentSegmentType(saved)]);
      return withCode;
    } catch (err) {
      rethrowDbError(err);
    }
  }

  private async getOrThrow(id: string): Promise<WorkSession> {
    const record = await this.findOne(id);
    if (!record) throw new NotFoundException(`WorkSession ${id} not found`);
    return record;
  }

  // [§35] "Record when the technician starts the job. Allow recording
  // immediately or later." -- the "later" path: callable any time while the
  // session is still open, independent of check-in.
  async startJob(id: string): Promise<WorkSession> {
    const current = await this.getOrThrow(id);
    if (current.checkOutAt) {
      throw new ConflictException(`WorkSession ${id} is already checked out; cannot start the job now`);
    }
    if (current.startedAt) {
      throw new ConflictException(`WorkSession ${id} already has a recorded job start (${current.startedAt.toISOString()})`);
    }
    try {
      await this.repository.update({ id }, { startedAt: new Date() });
    } catch (err) {
      rethrowDbError(err);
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
  async checkOut(id: string, dto: CheckOutDto): Promise<WorkSession> {
    const current = await this.getOrThrow(id);
    if (current.checkOutAt) {
      throw new ConflictException(`WorkSession ${id} is already checked out`);
    }
    const now = new Date();
    try {
      await this.dataSource.transaction(async (manager) => {
        const sessionRepo = manager.withRepository(this.repository);
        await sessionRepo.update(
          { id },
          {
            status: 'completed',
            checkOutAt: now,
            checkOutSelfieStorageKey: dto.selfieStorageKey ?? null,
            checkOutLatitude: dto.latitude?.toString() ?? null,
            checkOutLongitude: dto.longitude?.toString() ?? null,
            checkOutAccuracy: dto.accuracy?.toString() ?? null,
            ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          },
        );
        // [Technician two-layer check-in flow audit/fix] "closes whichever
        // segment is open (work or break)" -- same transaction as the
        // session update above, so a failure here cannot leave the session
        // closed with a segment still open.
        const segmentRepo = manager.withRepository(this.segmentRepository);
        const openSegment = await segmentRepo.findOne({ where: { workSessionId: id, endedAt: IsNull() } });
        if (openSegment) {
          await segmentRepo.update({ id: openSegment.id }, { endedAt: now });
        }
      });
    } catch (err) {
      rethrowDbError(err);
    }

    return this.getOrThrow(id);
  }

  // [Technician two-layer check-in flow audit/fix] "Confirm job status
  // (separate step after check-out): sets job_status_at_checkout ... and
  // only then is the technician report created." Requires the session to
  // already be checked out -- this step never reopens a session.
  async confirmJobStatus(id: string, dto: ConfirmJobStatusDto): Promise<WorkSession> {
    const current = await this.getOrThrow(id);
    if (!current.checkOutAt) {
      throw new ConflictException(`WorkSession ${id} must be checked out before confirming its job status`);
    }
    try {
      await this.repository.update({ id }, { jobStatusAtCheckout: dto.jobStatus });
    } catch (err) {
      rethrowDbError(err);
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
      } as unknown as UpdateScheduledJobDto);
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
  async startBreak(id: string, createdBy: string): Promise<WorkSession> {
    const current = await this.getOrThrow(id);
    if (current.checkOutAt) {
      throw new ConflictException(`WorkSession ${id} is already checked out`);
    }
    const openSegment = await this.getOpenSegment(id);
    if (!openSegment) {
      throw new ConflictException(`WorkSession ${id} has no open segment to pause -- this should not happen for a session that is not checked out`);
    }
    if (openSegment.segmentType === 'break') {
      throw new ConflictException(`WorkSession ${id} is already on break`);
    }
    const now = new Date();
    try {
      await this.dataSource.transaction(async (manager) => {
        const segmentRepo = manager.withRepository(this.segmentRepository);
        await segmentRepo.update({ id: openSegment.id }, { endedAt: now });
        await segmentRepo.save(
          segmentRepo.create({
            workSessionId: id,
            userId: current.userId,
            segmentType: 'break',
            startedAt: now,
            createdBy,
          }),
        );
      });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  // [Technician two-layer check-in flow audit/fix] "Resume: closes the
  // open 'break' segment and opens a 'work' segment." Symmetric with
  // startBreak() above.
  async resumeFromBreak(id: string, createdBy: string): Promise<WorkSession> {
    const current = await this.getOrThrow(id);
    if (current.checkOutAt) {
      throw new ConflictException(`WorkSession ${id} is already checked out`);
    }
    const openSegment = await this.getOpenSegment(id);
    if (!openSegment) {
      throw new ConflictException(`WorkSession ${id} has no open segment to resume from -- this should not happen for a session that is not checked out`);
    }
    if (openSegment.segmentType === 'work') {
      throw new ConflictException(`WorkSession ${id} is not currently on break`);
    }
    const now = new Date();
    try {
      await this.dataSource.transaction(async (manager) => {
        const segmentRepo = manager.withRepository(this.segmentRepository);
        await segmentRepo.update({ id: openSegment.id }, { endedAt: now });
        await segmentRepo.save(
          segmentRepo.create({
            workSessionId: id,
            userId: current.userId,
            segmentType: 'work',
            startedAt: now,
            createdBy,
          }),
        );
      });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  async cancel(id: string): Promise<WorkSession> {
    const current = await this.getOrThrow(id);
    if (current.checkOutAt) {
      throw new ConflictException(`WorkSession ${id} is already closed`);
    }
    try {
      await this.repository.update({ id }, { status: 'cancelled', checkOutAt: new Date() });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  async update(id: string, dto: UpdateWorkSessionDto): Promise<WorkSession> {
    await this.getOrThrow(id);
    try {
      await this.repository.update({ id }, dto);
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  async remove(id: string): Promise<void> {
    await this.getOrThrow(id);
    try {
      await this.repository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
