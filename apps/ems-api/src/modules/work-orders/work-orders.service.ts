import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, FindOptionsWhere, ILike, In, IsNull, Not, Repository } from 'typeorm';
import { WorkOrder } from './entities/work-order.entity';
import { CreateWorkOrderDto, WorkOrderPriority, WorkOrderStatus, WorkOrderType } from './dto/create-work-order.dto';
import { UpdateWorkOrderDto } from './dto/update-work-order.dto';
import { rethrowDbError } from '../../common/db-error.util';
import { WorkSession } from '../work-sessions/entities/work-session.entity';
import { WorkProgressUpdate } from '../work-progress/entities/work-progress-update.entity';
import { WorkAssignment } from '../work-assignments/entities/work-assignment.entity';
import { TeamMember } from '../team-members/entities/team-member.entity';
import { WorkOrderQuotation } from './entities/work-order-quotation.entity';
import { Quotation } from '../sales/quotations/entities/quotation.entity';
import { ScheduledJob } from './scheduling/entities/scheduled-job.entity';
import { ScheduledJobStatus } from './scheduling/dto/create-scheduled-job.dto';
import { JobSystemsService } from '../job-classifications/job-systems.service';
import { JobActionsService } from '../job-classifications/job-actions.service';
import { JobSystemMaster } from '../job-classifications/entities/job-system.entity';
import { JobActionMaster } from '../job-classifications/entities/job-action.entity';

// claude_prompt.txt ("Complete Work Order Job Classification Migration --
// Backend & Frontend"), section 2.2: JOB_SYSTEM_ENUM_TO_CODE and the
// legacy-`jobSystem`-enum-to-Master-Table translation it backed
// (resolveJobSystemIdFromLegacyJobSystem(), formerly here) are removed
// entirely -- "Remove the remaining legacy jobSystem compatibility
// bridge from application code and DTOs." jobSystemId/jobActionId are
// now the only classification inputs anywhere on this service.

// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 2: the shape of a project-scoped work-order create/update --
// never a full CreateWorkOrderDto/UpdateWorkOrderDto (those require
// number/type/projectId directly, which this route never accepts in the
// body). Declared here, not in the new project-work-orders module's own
// DTO files, so this file is the one place that knows exactly what
// createForProject()/updateForProject() accept.
export interface CreateWorkOrderForProjectInput {
  projectId: string;
  createdBy: string;
  title: string;
  description?: string;
  // claude_prompt.txt ("Backend Fix -- Work Order Legacy Column Mapping &
  // Vessel Abbreviation DTO"), Issue 1: workTypeId (and the whole
  // workTypeId -> operations.work_types -> job_systems translation bridge
  // it fed) is removed, not merely deprecated -- 1796208000000-
  // RetireLegacyWorkOrderClassification drops operations.work_types
  // entirely, not just operations.work_orders.work_type_id, so this
  // bridge can no longer be "translated into the new classification model
  // without accessing removed database columns" (the task's own
  // condition for keeping a legacy field) -- its lookup table is gone.
  // jobSystemId/jobActionId remain the only classification inputs here.
  jobSystemId?: string | null;
  jobActionId?: string | null;
  jobCode?: string;
  priority?: WorkOrderPriority;
  status?: WorkOrderStatus;
  scheduleStart: string;
  scheduleEnd: string;
  billable?: boolean;
  notes?: string;
}

export interface UpdateWorkOrderForProjectInput {
  title?: string;
  description?: string;
  jobSystemId?: string | null;
  jobActionId?: string | null;
  jobCode?: string | null;
  priority?: WorkOrderPriority;
  status?: WorkOrderStatus;
  scheduleStart?: string;
  scheduleEnd?: string;
  billable?: boolean;
  notes?: string;
}

// [Work Order lifecycle] "Work Order Progress" has no column of its own on
// operations.work_orders -- hr.work_progress_updates (an existing,
// append-only, cross-work-target log, §31) is the only place progress is
// ever recorded for a Work Order, exactly as for a Project/Scheduled
// Job/Task. `progress` here is a value computed fresh on every read, not a
// stored column -- see WorkOrderService.attachProgress() below for why.
//
// [Multi-technician assignment] `technicians` is likewise never a stored
// column -- it's every hr.work_assignments row pointing at this Work
// Order's id, resolved to the assigned team member's id/name, computed
// fresh on every read. This is the ONLY place "who is assigned to this
// Work Order" is read from; operations.work_orders.assigned_to (the old
// single-technician column) still exists but is no longer written by the
// create/edit forms -- see CreateWorkOrderDto's own comment.
type WorkOrderWithProgressOnly = WorkOrder & { progress: number | null };

type WorkOrderWithProgressAndTechnicians = WorkOrderWithProgressOnly & {
  technicians: { id: string; name: string }[];
};

// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirement 1: `quotationIds` is, like `technicians` above, never a
// stored column on operations.work_orders -- it's every
// operations.work_order_quotations row pointing at this Work Order's id,
// computed fresh on every read, same "no separate, driftable copy"
// reasoning as `technicians`.
type WorkOrderWithProgressTechniciansAndQuotations = WorkOrderWithProgressAndTechnicians & {
  quotationIds: string[];
};

// claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
// Order Integration"), Section 4: "Return the associated Job System and
// Job Action information in Work Order responses." Named `jobSystemInfo`/
// `jobActionInfo` (not `jobSystem`/`jobAction`) -- originally to avoid
// colliding with the raw legacy `jobSystem` column/DTO field the live
// ems-frontend form still read at the time; that column and field are
// both gone now (claude_prompt.txt, "Complete Work Order Job
// Classification Migration -- Backend & Frontend", sections 1/2.2), and
// ems-frontend now reads `jobSystemInfo`/`jobActionInfo` directly (same
// round, section 3.1) -- the names are kept as-is rather than renamed,
// since renaming them now would be an unrelated, purely cosmetic change.
// Like `progress`/`technicians`/`quotationIds` above, these are computed
// fresh on every read (via attachJobClassification()/
// attachJobClassificationToAll() below), never stored columns -- null
// when the Work Order has no jobSystemId/jobActionId set.
export type WorkOrderWithProgress = WorkOrderWithProgressTechniciansAndQuotations & {
  jobSystemInfo: Pick<JobSystemMaster, 'id' | 'code' | 'name' | 'isActive'> | null;
  jobActionInfo: Pick<JobActionMaster, 'id' | 'code' | 'name' | 'isActive'> | null;
};

@Injectable()
export class WorkOrderService {
  constructor(
    @InjectRepository(WorkOrder)
    private readonly workOrderRepository: Repository<WorkOrder>,
    // [Work Order lifecycle] Read-only repositories for two other modules'
    // tables -- see work-orders.module.ts for why these are plain
    // TypeOrmModule.forFeature registrations rather than importing
    // WorkSessionService/WorkProgressService (which would be circular).
    @InjectRepository(WorkSession)
    private readonly workSessionRepository: Repository<WorkSession>,
    @InjectRepository(WorkProgressUpdate)
    private readonly workProgressRepository: Repository<WorkProgressUpdate>,
    // [Multi-technician assignment] Read-write this time (attach on every
    // read, reconcile on create/update) -- same bare-entity pattern, same
    // circularity reason, see work-orders.module.ts.
    @InjectRepository(WorkAssignment)
    private readonly workAssignmentRepository: Repository<WorkAssignment>,
    @InjectRepository(TeamMember)
    private readonly teamMemberRepository: Repository<TeamMember>,
    // claude_prompt.txt ("Atomic technician assignment on the new
    // work-order routes"): needed so createForProject()/updateForProject()
    // can run the work-order write and the technician-sync write in one
    // transaction. Purely additive -- no existing method uses this.
    @InjectDataSource()
    private readonly dataSource: DataSource,
    // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD &
    // Work Order Integration"), Section 4/5: reused via JobClassificationsModule
    // (imported by work-orders.module.ts) rather than re-implemented here --
    // "validate exists and is active" lives in exactly one place.
    private readonly jobSystemsService: JobSystemsService,
    private readonly jobActionsService: JobActionsService,
  ) {}

  // [Work Order lifecycle] A completed Work Order's progress is always
  // reported as a hard 100, computed here rather than written as a
  // synthetic hr.work_progress_updates row -- inserting one would need an
  // attributed user_id/created_by (both NOT NULL, FK'd to core.users)
  // that this service has no real actor for on a plain status-only PATCH.
  // Computing it instead means
  // "status = completed" and "progress = 100" can never independently
  // drift out of sync, by construction -- satisfying "the system must not
  // allow status=completed + progress<100" unconditionally, not just at
  // the moment of transition. A non-completed Work Order's progress is
  // still exactly whatever its latest real progress update says
  // (unchanged from before this existed -- there simply was no `progress`
  // field on the API response at all until now).
  private async attachProgress(workOrder: WorkOrder): Promise<WorkOrderWithProgressOnly> {
    if (workOrder.status === WorkOrderStatus.COMPLETED) {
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
  private async attachProgressToAll(workOrders: WorkOrder[]): Promise<WorkOrderWithProgressOnly[]> {
    const nonCompletedIds = workOrders.filter((w) => w.status !== WorkOrderStatus.COMPLETED).map((w) => w.id);

    const latestByWorkOrder = new Map<string, number | null>();
    if (nonCompletedIds.length > 0) {
      const updates = await this.workProgressRepository.find({
        where: nonCompletedIds.map((workOrderId) => ({ workOrderId })),
        order: { occurredAt: 'DESC' },
      });
      for (const update of updates) {
        if (!update.workOrderId || latestByWorkOrder.has(update.workOrderId)) continue;
        latestByWorkOrder.set(update.workOrderId, update.progressPercent);
      }
    }

    return workOrders.map((w) => ({
      ...w,
      progress: w.status === WorkOrderStatus.COMPLETED ? 100 : (latestByWorkOrder.get(w.id) ?? null),
    }));
  }

  // [Multi-technician assignment] Every hr.work_assignments row pointing at
  // this Work Order, resolved to `{id, name}` pairs -- see the
  // WorkOrderWithProgress comment for why this is computed fresh rather
  // than stored.
  private async attachTechnicians(workOrder: WorkOrderWithProgressOnly): Promise<WorkOrderWithProgressAndTechnicians> {
    const assignments = await this.workAssignmentRepository.find({ where: { workOrderId: workOrder.id } });
    if (assignments.length === 0) return { ...workOrder, technicians: [] };
    // [Adapt ems-backend to the new core.users schema] isEmployee filter
    // removed -- every row of core.users is a person now. [Backend
    // identity model cleanup, claude_prompt.txt] The TeamMember lookup
    // itself is retained -- it is the TeamMember View's own "look up a
    // display name" feature, not an identity dependency -- but it is now
    // keyed by WorkAssignment.userId, not a TeamMember-specific field.
    const teamMembers = await this.teamMemberRepository.find({
      where: assignments.map((a) => ({ id: a.userId })),
    });
    const byId = new Map(teamMembers.map((m) => [m.id, m]));
    const technicians = assignments
      .map((a) => byId.get(a.userId))
      .filter((m): m is TeamMember => !!m)
      .map((m) => ({ id: m.id, name: m.name }));
    return { ...workOrder, technicians };
  }

  // Same rule as attachTechnicians(), batched for findAll()/findByIds() --
  // one query for every Work Order's assignments instead of one per row,
  // same pattern as attachProgressToAll() above.
  private async attachTechniciansToAll(workOrders: WorkOrderWithProgressOnly[]): Promise<WorkOrderWithProgressAndTechnicians[]> {
    if (workOrders.length === 0) return [];
    const assignments = await this.workAssignmentRepository.find({
      where: workOrders.map((w) => ({ workOrderId: w.id })),
    });
    if (assignments.length === 0) return workOrders.map((w) => ({ ...w, technicians: [] }));

    const teamMembers = await this.teamMemberRepository.find({
      where: [...new Set(assignments.map((a) => a.userId))].map((id) => ({ id })),
    });
    const memberById = new Map(teamMembers.map((m) => [m.id, m]));

    const byWorkOrder = new Map<string, { id: string; name: string }[]>();
    for (const a of assignments) {
      if (!a.workOrderId) continue;
      const member = memberById.get(a.userId);
      if (!member) continue;
      const list = byWorkOrder.get(a.workOrderId) ?? [];
      list.push({ id: member.id, name: member.name });
      byWorkOrder.set(a.workOrderId, list);
    }
    return workOrders.map((w) => ({ ...w, technicians: byWorkOrder.get(w.id) ?? [] }));
  }

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 1: every operations.work_order_quotations row pointing at
  // this Work Order, resolved to bare quotation ids -- same "computed
  // fresh on every read" treatment as attachTechnicians() above, just
  // without a name to resolve (a quotation has no single display name the
  // way a technician has; the caller already has /sales/quotations/:id for
  // detail if it needs more than the id).
  private async attachQuotations(
    workOrder: WorkOrderWithProgressAndTechnicians,
  ): Promise<WorkOrderWithProgressTechniciansAndQuotations> {
    const links = await this.dataSource.getRepository(WorkOrderQuotation).find({ where: { workOrderId: workOrder.id } });
    return { ...workOrder, quotationIds: links.map((l) => l.quotationId) };
  }

  private async attachQuotationsToAll(
    workOrders: WorkOrderWithProgressAndTechnicians[],
  ): Promise<WorkOrderWithProgressTechniciansAndQuotations[]> {
    if (workOrders.length === 0) return [];
    const links = await this.dataSource.getRepository(WorkOrderQuotation).find({
      where: { workOrderId: In(workOrders.map((w) => w.id)) },
    });
    const byWorkOrder = new Map<string, string[]>();
    for (const link of links) {
      const list = byWorkOrder.get(link.workOrderId) ?? [];
      list.push(link.quotationId);
      byWorkOrder.set(link.workOrderId, list);
    }
    return workOrders.map((w) => ({ ...w, quotationIds: byWorkOrder.get(w.id) ?? [] }));
  }

  // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
  // Order Integration"), Section 4: same "compute fresh on every read"
  // treatment as attachProgress()/attachTechnicians()/attachQuotations()
  // above -- see WorkOrderWithProgress's own comment for why these aren't
  // stored columns and aren't named `jobSystem`/`jobAction`.
  private async attachJobClassification(
    workOrder: WorkOrderWithProgressTechniciansAndQuotations,
  ): Promise<WorkOrderWithProgress> {
    const [jobSystemInfo, jobActionInfo] = await Promise.all([
      workOrder.jobSystemId ? this.jobSystemsService.findOne(workOrder.jobSystemId).catch(() => null) : null,
      workOrder.jobActionId ? this.jobActionsService.findOne(workOrder.jobActionId).catch(() => null) : null,
    ]);
    return {
      ...workOrder,
      jobSystemInfo: jobSystemInfo
        ? { id: jobSystemInfo.id, code: jobSystemInfo.code, name: jobSystemInfo.name, isActive: jobSystemInfo.isActive }
        : null,
      jobActionInfo: jobActionInfo
        ? { id: jobActionInfo.id, code: jobActionInfo.code, name: jobActionInfo.name, isActive: jobActionInfo.isActive }
        : null,
    };
  }

  // Same rule as attachJobClassification(), batched for findAll()/
  // findByIds()/findByProjectId() -- one query per Master Table instead of
  // one per row, same pattern as attachProgressToAll()/attachTechniciansToAll().
  private async attachJobClassificationToAll(
    workOrders: WorkOrderWithProgressTechniciansAndQuotations[],
  ): Promise<WorkOrderWithProgress[]> {
    if (workOrders.length === 0) return [];
    const jobSystemIds = [...new Set(workOrders.map((w) => w.jobSystemId).filter((id): id is string => !!id))];
    const jobActionIds = [...new Set(workOrders.map((w) => w.jobActionId).filter((id): id is string => !!id))];
    const [jobSystems, jobActions] = await Promise.all([
      jobSystemIds.length > 0
        ? this.dataSource.getRepository(JobSystemMaster).find({ where: { id: In(jobSystemIds) } })
        : Promise.resolve([] as JobSystemMaster[]),
      jobActionIds.length > 0
        ? this.dataSource.getRepository(JobActionMaster).find({ where: { id: In(jobActionIds) } })
        : Promise.resolve([] as JobActionMaster[]),
    ]);
    const jobSystemById = new Map(jobSystems.map((m) => [m.id, m]));
    const jobActionById = new Map(jobActions.map((m) => [m.id, m]));
    return workOrders.map((w) => {
      const jobSystemInfo = w.jobSystemId ? jobSystemById.get(w.jobSystemId) : undefined;
      const jobActionInfo = w.jobActionId ? jobActionById.get(w.jobActionId) : undefined;
      return {
        ...w,
        jobSystemInfo: jobSystemInfo
          ? { id: jobSystemInfo.id, code: jobSystemInfo.code, name: jobSystemInfo.name, isActive: jobSystemInfo.isActive }
          : null,
        jobActionInfo: jobActionInfo
          ? { id: jobActionInfo.id, code: jobActionInfo.code, name: jobActionInfo.name, isActive: jobActionInfo.isActive }
          : null,
      };
    });
  }

  // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
  // Order Integration"), Section 4/5, updated by claude_prompt.txt
  // ("Complete Work Order Job Classification Migration -- Backend &
  // Frontend"), section 2.2: jobSystemId/jobActionId are now the ONLY
  // classification inputs -- both the legacy `jobSystem` enum bridge and
  // the legacy `workTypeId` bridge are removed entirely. Only includes a
  // key in the returned patch when the corresponding input was present at
  // all (`!== undefined`) -- an omitted field must leave the existing
  // column untouched on a PATCH, exactly like every other optional field
  // on UpdateWorkOrderDto.
  private async resolveClassificationPatch(input: {
    jobSystemId?: string | null;
    jobActionId?: string | null;
  }): Promise<{ jobSystemId?: string | null; jobActionId?: string | null }> {
    const patch: { jobSystemId?: string | null; jobActionId?: string | null } = {};

    if (input.jobSystemId !== undefined) {
      patch.jobSystemId =
        input.jobSystemId === null ? null : (await this.jobSystemsService.assertActiveForWorkOrder(input.jobSystemId)).id;
    }

    if (input.jobActionId !== undefined) {
      patch.jobActionId =
        input.jobActionId === null ? null : (await this.jobActionsService.assertActiveForWorkOrder(input.jobActionId)).id;
    }

    return patch;
  }

  // [Complete Supplier Create and Update APIs, reused idiom] "Validate all
  // referenced [ids] before applying changes" -- checked against whichever
  // EntityManager the caller is already inside a transaction with.
  private async assertQuotationIdsExist(manager: EntityManager, quotationIds: string[]): Promise<void> {
    if (quotationIds.length === 0) return;
    const found = await manager.getRepository(Quotation).find({ where: { id: In(quotationIds) } });
    const foundIds = new Set(found.map((q) => q.id));
    const missing = quotationIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      throw new BadRequestException({ error: `Invalid quotationIds (no such quotation): ${missing.join(', ')}` });
    }
  }

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 1: reconciles this Work Order's
  // operations.work_order_quotations rows to EXACTLY `desiredQuotationIds`
  // -- same diff-add/diff-remove shape as syncTechnicians() above, so
  // calling this twice with the same set (or a set containing the same id
  // more than once -- `desired` is a Set) is a true no-op/idempotent
  // insert, never a duplicate-row attempt against
  // uq_work_order_quotations_pair. Unlike syncTechnicians(), this always
  // runs inside its OWN transaction when no `manager` is supplied (not
  // just when createForProject()/updateForProject() pass one in) --
  // Requirement 1's own test list explicitly asks for "transaction
  // rollback on failure" as a property of this feature itself, not only
  // of whichever caller happens to already be inside a transaction.
  async syncQuotations(workOrderId: string, desiredQuotationIds: string[], manager?: EntityManager): Promise<void> {
    if (manager) {
      await this.syncQuotationsWithManager(manager, workOrderId, desiredQuotationIds);
      return;
    }
    try {
      await this.dataSource.transaction((txManager) =>
        this.syncQuotationsWithManager(txManager, workOrderId, desiredQuotationIds),
      );
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      rethrowDbError(err);
    }
  }

  private async syncQuotationsWithManager(
    manager: EntityManager,
    workOrderId: string,
    desiredQuotationIds: string[],
  ): Promise<void> {
    const repo = manager.getRepository(WorkOrderQuotation);
    const desired = new Set(desiredQuotationIds);
    await this.assertQuotationIdsExist(manager, [...desired]);

    const existing = await repo.find({ where: { workOrderId } });
    const existingByQuotationId = new Map(existing.map((l) => [l.quotationId, l]));

    const toAdd = [...desired].filter((id) => !existingByQuotationId.has(id));
    const toRemove = existing.filter((l) => !desired.has(l.quotationId));

    if (toRemove.length > 0) {
      await repo.delete({ id: In(toRemove.map((l) => l.id)) });
    }
    if (toAdd.length > 0) {
      const rows = toAdd.map((quotationId) => repo.create({ workOrderId, quotationId }));
      await repo.save(rows);
    }
  }

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 3.2: "When a work order transitions to cancelled,
  // automatically cancel all associated scheduled jobs that have not
  // checked in. Preserve the status of jobs that have already checked in."
  //
  // "Checked in" is determined the same way the backend_ship_repair_audit
  // round confirmed it already is elsewhere in this codebase: a
  // hr.work_sessions row existing for that scheduled_job_id (checkInAt is
  // NOT NULL on every such row by construction -- see
  // work-session.entity.ts -- so mere existence of the row is sufficient,
  // no separate "has it got a check-in timestamp" check is needed). A
  // ScheduledJob's own `status` column is NOT used for this -- it is only
  // ever written at check-OUT/confirm-job-status time (WorkSessionService.
  // confirmJobStatus()), never at check-in, so it cannot distinguish
  // "not started" from "checked in, still in progress."
  //
  // `Not(ScheduledJobStatus.CANCELLED)` in the initial fetch is what makes
  // this idempotent/safe to call on every cancelling update, not just the
  // first one ("avoid repeatedly changing already-cancelled jobs" --
  // requirement 3.2's own wording): an already-cancelled job is excluded
  // from the candidate set entirely, so it is never re-written and never
  // re-enters `toCancelIds` even if this method is somehow invoked twice
  // for the same work order.
  private async cancelScheduledJobsForWorkOrder(manager: EntityManager, workOrderId: string): Promise<void> {
    const scheduledJobRepo = manager.getRepository(ScheduledJob);
    const candidates = await scheduledJobRepo.find({
      where: { workOrderId, status: Not(ScheduledJobStatus.CANCELLED) },
    });
    if (candidates.length === 0) return;

    const jobIds = candidates.map((j) => j.id);
    const checkedInRows: { scheduled_job_id: string }[] = await manager.query(
      `SELECT DISTINCT scheduled_job_id FROM hr.work_sessions WHERE scheduled_job_id = ANY($1::uuid[])`,
      [jobIds],
    );
    const checkedInIds = new Set(checkedInRows.map((r) => r.scheduled_job_id));
    const toCancelIds = jobIds.filter((id) => !checkedInIds.has(id));
    if (toCancelIds.length === 0) return;

    await scheduledJobRepo.update({ id: In(toCancelIds) }, { status: ScheduledJobStatus.CANCELLED });
  }

  // [Multi-technician assignment] Reconciles this Work Order's
  // hr.work_assignments rows to EXACTLY `desiredUserIds` -- adds rows
  // for ids not yet assigned, removes rows for ids no longer desired,
  // leaves an already-matching row untouched. Diffed against the current
  // rows rather than "delete everything, reinsert", specifically so
  // calling this twice with the same set is a true no-op: no duplicate
  // rows (hr.work_assignments has no unique constraint on
  // (user_id, work_order_id) -- confirmed by inspecting its real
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
  async syncTechnicians(
    workOrderId: string,
    desiredUserIds: string[],
    actingUserId: string,
    manager?: EntityManager,
  ): Promise<void> {
    const workAssignmentRepo = manager ? manager.getRepository(WorkAssignment) : this.workAssignmentRepository;
    const desired = new Set(desiredUserIds);
    const existing = await workAssignmentRepo.find({ where: { workOrderId } });
    const existingByUserId = new Map(existing.map((a) => [a.userId, a]));

    const toAdd = [...desired].filter((id) => !existingByUserId.has(id));
    const toRemove = existing.filter((a) => !desired.has(a.userId));

    if (toAdd.length > 0) {
      const rows = toAdd.map((userId) =>
        workAssignmentRepo.create({ userId, workOrderId, assignedBy: actingUserId }),
      );
      await workAssignmentRepo.save(rows);
    }
    if (toRemove.length > 0) {
      await workAssignmentRepo.delete({ id: In(toRemove.map((a) => a.id)) });
    }
  }

  // `search` matches job_code (with or without a leading '#') or number, case-insensitive substring.
  private searchWhere(search?: string): FindOptionsWhere<WorkOrder>[] | undefined {
    const term = search?.trim().replace(/^#/, '');
    if (!term) return undefined;
    const like = ILike(`%${term.replace(/[\\%_]/g, '\\$&')}%`);
    return [{ jobCode: like }, { number: like }];
  }

  async findAll(search?: string): Promise<WorkOrderWithProgress[]> {
    const workOrders = await this.workOrderRepository.find({ where: this.searchWhere(search), order: { createdAt: 'DESC' } });
    const withProgress = await this.attachProgressToAll(workOrders);
    const withTechnicians = await this.attachTechniciansToAll(withProgress);
    const withQuotations = await this.attachQuotationsToAll(withTechnicians);
    return this.attachJobClassificationToAll(withQuotations);
  }

  async findOne(id: string): Promise<WorkOrderWithProgress | null> {
    const workOrder = await this.workOrderRepository.findOne({ where: { id } });
    if (!workOrder) return null;
    const withProgress = await this.attachProgress(workOrder);
    const withTechnicians = await this.attachTechnicians(withProgress);
    const withQuotations = await this.attachQuotations(withTechnicians);
    return this.attachJobClassification(withQuotations);
  }

  // [Visibility fix] Used by WorkOrderController.findAll() to scope a
  // non-"see all" caller's list down to exactly the Work Orders their own
  // hr.work_assignments rows point at -- same attachProgress/attachTechnicians
  // treatment as every other read path, and an empty `ids` array
  // short-circuits to `[]` rather than an unbounded `IN ()` (which some
  // drivers reject outright).
  async findByIds(ids: string[], search?: string): Promise<WorkOrderWithProgress[]> {
    if (ids.length === 0) return [];
    const where = (this.searchWhere(search) ?? [{}]).map((w) => ({ ...w, id: In(ids) }));
    const workOrders = await this.workOrderRepository.find({ where, order: { createdAt: 'DESC' } });
    const withProgress = await this.attachProgressToAll(workOrders);
    const withTechnicians = await this.attachTechniciansToAll(withProgress);
    const withQuotations = await this.attachQuotationsToAll(withTechnicians);
    return this.attachJobClassificationToAll(withQuotations);
  }

  async create(dto: CreateWorkOrderDto): Promise<WorkOrderWithProgress> {
    // technicianIds/quotationIds aren't WorkOrder columns --
    // WorkOrderController handles them separately via syncTechnicians()/
    // syncQuotations() once the row (and its real id) exists.
    const { technicianIds: _technicianIds, quotationIds: _quotationIds, ...rest } = dto;
    // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD &
    // Work Order Integration"), Section 4: resolved BEFORE the try block
    // so assertActiveForWorkOrder()'s own 400/404 propagates as-is (not
    // wrapped by rethrowDbError, which only translates real DB errors).
    const classificationPatch = await this.resolveClassificationPatch({
      jobSystemId: dto.jobSystemId,
      jobActionId: dto.jobActionId,
    });
    try {
      // actualCost is never set here -- operations.recompute_work_order_
      // actual_cost() maintains it entirely from job_parts; the row is
      // created with the DB's own default (0) and the app only ever reads
      // it back afterward.
      const entity = this.workOrderRepository.create({
        ...rest,
        ...classificationPatch,
        estimatedHours: rest.estimatedHours?.toString(),
        actualHours: rest.actualHours?.toString(),
        estimatedCost: rest.estimatedCost?.toString(),
      });
      const saved = await this.workOrderRepository.save(entity);
      // Reload so DB-generated values (job_code) are returned.
      const reloaded = (await this.workOrderRepository.findOne({ where: { id: saved.id } })) ?? saved;
      const withProgress = await this.attachProgress(reloaded);
      return this.attachJobClassification({ ...withProgress, technicians: [], quotationIds: [] });
    } catch (err) {
      rethrowDbError(err);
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
  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 3.2: now wrapped in a transaction (was a bare
  // `repository.update()` before this round) specifically so that, when
  // this PATCH sets status to cancelled, the Work Order's own status write
  // and the scheduled-job cancellation cascade either both commit or
  // neither does -- "transaction handling so that work-order cancellation
  // and scheduled-job cancellation remain consistent." The cascade only
  // ever runs when `dto.status === CANCELLED` is actually present on THIS
  // request (not merely "the work order happens to already be cancelled"),
  // matching the open-session COMPLETED guard immediately above's own
  // "only when this request is actually setting status to X" convention.
  async update(id: string, dto: UpdateWorkOrderDto): Promise<WorkOrderWithProgress | null> {
    if (dto.status === WorkOrderStatus.COMPLETED) {
      const openSession = await this.workSessionRepository.findOne({
        where: { workOrderId: id, checkOutAt: IsNull() },
      });
      if (openSession) {
        throw new ConflictException(
          `Cannot mark Work Order ${id} as completed while Work Session ${openSession.id} is still open -- check out first.`,
        );
      }
    }
    // technicianIds/quotationIds aren't WorkOrder columns --
    // WorkOrderController reconciles them separately via syncTechnicians()/
    // syncQuotations(), same as create().
    const { technicianIds: _technicianIds, quotationIds: _quotationIds, ...rest } = dto;
    // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD &
    // Work Order Integration"), Section 4: resolved BEFORE the transaction
    // for the same reason as create() above. Only includes jobSystemId/
    // jobActionId keys when the request actually sent a classification
    // field -- see resolveClassificationPatch()'s own comment for why an
    // omitted field must leave the existing column untouched.
    const classificationPatch = await this.resolveClassificationPatch({
      jobSystemId: dto.jobSystemId,
      jobActionId: dto.jobActionId,
    });
    try {
      await this.dataSource.transaction(async (manager) => {
        // actualCost is never written here either -- see create() above.
        await manager.getRepository(WorkOrder).update(
          { id },
          {
            ...rest,
            ...classificationPatch,
            estimatedHours: rest.estimatedHours?.toString(),
            actualHours: rest.actualHours?.toString(),
            estimatedCost: rest.estimatedCost?.toString(),
          },
        );
        if (dto.status === WorkOrderStatus.CANCELLED) {
          await this.cancelScheduledJobsForWorkOrder(manager, id);
        }
      });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  // operations.technician_reports.work_order_id is ON DELETE SET NULL, so
  // deleting a work order never orphans a report -- it just clears the
  // reference. operations.job_parts.work_order_id is ON DELETE CASCADE,
  // so any attached job parts are deleted with it.
  async remove(id: string): Promise<void> {
    try {
      await this.workOrderRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }

  // claude_prompt.txt ("Backend phase 2 of the ship-repair project
  // system"), Part 2, item 2: "GET (list that project's work orders)."
  // New, additive method -- findAll()/findByIds() above are untouched.
  async findByProjectId(projectId: string): Promise<WorkOrderWithProgress[]> {
    const workOrders = await this.workOrderRepository.find({ where: { projectId }, order: { createdAt: 'DESC' } });
    const withProgress = await this.attachProgressToAll(workOrders);
    const withTechnicians = await this.attachTechniciansToAll(withProgress);
    const withQuotations = await this.attachQuotationsToAll(withTechnicians);
    return this.attachJobClassificationToAll(withQuotations);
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
  async createForProject(
    input: CreateWorkOrderForProjectInput,
    technicianIds: string[] | undefined,
    actingUserId: string,
  ): Promise<WorkOrderWithProgress> {
    // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD &
    // Work Order Integration"), Section 4/5, updated by claude_prompt.txt
    // ("Backend Fix -- Work Order Legacy Column Mapping & Vessel
    // Abbreviation DTO"), Issue 1: same resolution as create() above,
    // applied to this second DTO entry point into the same
    // operations.work_orders row -- workTypeId is no longer accepted or
    // resolved here (see CreateWorkOrderForProjectInput's own updated
    // comment on why that bridge can no longer be preserved).
    const classificationPatch = await this.resolveClassificationPatch({
      jobSystemId: input.jobSystemId,
      jobActionId: input.jobActionId,
    });
    let savedId: string;
    try {
      savedId = await this.dataSource.transaction(async (manager) => {
        const workOrderRepo = manager.getRepository(WorkOrder);
        const entity = workOrderRepo.create({
          title: input.title,
          description: input.description ?? null,
          type: WorkOrderType.OTHER,
          jobSystemId: classificationPatch.jobSystemId ?? null,
          jobActionId: classificationPatch.jobActionId ?? null,
          jobCode: input.jobCode ?? null,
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
    } catch (err) {
      rethrowDbError(err);
    }
    return (await this.findOne(savedId!))!;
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
  async updateForProject(
    id: string,
    dto: UpdateWorkOrderForProjectInput,
    technicianIds: string[] | undefined,
    actingUserId: string,
  ): Promise<WorkOrderWithProgress | null> {
    if (dto.status === WorkOrderStatus.COMPLETED) {
      const openSession = await this.workSessionRepository.findOne({
        where: { workOrderId: id, checkOutAt: IsNull() },
      });
      if (openSession) {
        throw new ConflictException(
          `Cannot mark Work Order ${id} as completed while Work Session ${openSession.id} is still open -- check out first.`,
        );
      }
    }
    // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD &
    // Work Order Integration"), Section 4/5: same resolution as
    // createForProject() above -- resolved before the transaction.
    // jobSystemId/jobActionId are excluded from the raw spread, since
    // those are the new, validated fields that must never reach the
    // UPDATE unvalidated. claude_prompt.txt ("Backend Fix -- Work Order
    // Legacy Column Mapping & Vessel Abbreviation DTO"), Issue 1:
    // `workTypeId` no longer exists on UpdateWorkOrderForProjectInput at
    // all (see that interface's own comment), so there is nothing left to
    // strip out of `rest` or resolve here any more.
    const { jobSystemId: _jobSystemId, jobActionId: _jobActionId, ...rest } = dto;
    const classificationPatch = await this.resolveClassificationPatch({
      jobSystemId: dto.jobSystemId,
      jobActionId: dto.jobActionId,
    });
    try {
      await this.dataSource.transaction(async (manager) => {
        const workOrderRepo = manager.getRepository(WorkOrder);
        await workOrderRepo.update({ id }, { ...rest, ...classificationPatch });
        if (technicianIds !== undefined) {
          await this.syncTechnicians(id, technicianIds, actingUserId, manager);
        }
        // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
        // Requirement 3.2: "ensure the behavior applies to every
        // applicable work-order cancellation path" -- this project-scoped
        // route is the second (and, per the audit, only other) path that
        // can set a Work Order's status to cancelled, so it gets the exact
        // same cascade, in the exact same transaction, as update() above.
        if (dto.status === WorkOrderStatus.CANCELLED) {
          await this.cancelScheduledJobsForWorkOrder(manager, id);
        }
      });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }
}
