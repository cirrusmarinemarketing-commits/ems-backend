import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, FindOptionsWhere, Repository } from 'typeorm';
import { WorkAssignment } from './entities/work-assignment.entity';
import { WorkOrder } from '../work-orders/entities/work-order.entity';
import { CreateWorkAssignmentDto } from './dto/create-work-assignment.dto';
import { UpdateWorkAssignmentDto } from './dto/update-work-assignment.dto';
import { rethrowDbError } from '../../common/db-error.util';
import { assertExactlyOneWorkTarget } from '../../common/work-target.util';

export interface FindWorkAssignmentsQuery {
  userId?: string;
  projectId?: string;
  workOrderId?: string;
  scheduledJobId?: string;
  taskId?: string;
  // [My Work filtering fix] When true, assignments whose workOrderId points
  // at a `completed` Work Order are excluded from the result -- "Assigned
  // Work" means "assigned AND not completed" (assignments with no
  // workOrderId at all, e.g. a Project/Scheduled Job/Task target, are never
  // affected by this flag). Defaults to false/undefined so every existing
  // caller of findAll() (EmployeeDetailPage, AssignmentsPage, the
  // Technician Report form, the generic /work-assignments API) keeps seeing
  // its full, unfiltered assignment list -- this is opt-in, not a change to
  // the endpoint's default behavior.
  excludeCompletedWorkOrders?: boolean;
}

@Injectable()
export class WorkAssignmentService {
  constructor(
    @InjectRepository(WorkAssignment)
    private readonly repository: Repository<WorkAssignment>,
    @InjectRepository(WorkOrder)
    private readonly workOrderRepository: Repository<WorkOrder>,
  ) {}

  async findAll(query: FindWorkAssignmentsQuery = {}): Promise<WorkAssignment[]> {
    const where: FindOptionsWhere<WorkAssignment> = {};
    if (query.userId) where.userId = query.userId;
    if (query.projectId) where.projectId = query.projectId;
    if (query.workOrderId) where.workOrderId = query.workOrderId;
    if (query.scheduledJobId) where.scheduledJobId = query.scheduledJobId;
    if (query.taskId) where.taskId = query.taskId;
    const assignments = await this.repository.find({ where, order: { assignedAt: 'DESC' } });
    if (!query.excludeCompletedWorkOrders) return assignments;

    const workOrderIds = [...new Set(assignments.filter((a) => a.workOrderId).map((a) => a.workOrderId as string))];
    if (workOrderIds.length === 0) return assignments;
    const completedIds = new Set(
      (
        await this.workOrderRepository.find({
          where: workOrderIds.map((id) => ({ id })),
          select: { id: true, status: true },
        })
      )
        .filter((w) => w.status === 'completed')
        .map((w) => w.id),
    );
    return assignments.filter((a) => !a.workOrderId || !completedIds.has(a.workOrderId));
  }

  findOne(id: string): Promise<WorkAssignment | null> {
    return this.repository.findOne({ where: { id } });
  }

  async create(dto: CreateWorkAssignmentDto): Promise<WorkAssignment> {
    assertExactlyOneWorkTarget(dto);
    const entity = this.repository.create({
      userId: dto.userId,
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
    } catch (err) {
      rethrowDbError(err);
    }
  }

  // [Auto-create assignment on ad-hoc check-in] Called from
  // WorkSessionService.checkIn() for the Work Order target only -- see that
  // file's own comment for why Work Order is the sole target this applies
  // to. Raw INSERT ... ON CONFLICT DO NOTHING rather than a check-then-
  // insert: uq_work_assignments_user_work_order (renamed from
  // uq_work_assignments_team_member_work_order by migration
  // OneUserColumnPerLinkPartBRenameTeamMember) is the real arbiter, so this
  // is safe even if two check-ins for the same person/Work Order somehow
  // raced (in practice checkIn()'s own one-open-session-per-person guard
  // already makes that near-impossible, but this doesn't rely on that).
  // Marked via the existing free-text `notes` column so an auto-created
  // row stays distinguishable from a deliberately pre-planned one -- no
  // new schema for this alone. Accepts an optional EntityManager so the
  // caller can run this inside its OWN transaction (checkIn() does,
  // alongside the session insert) -- falls back to this service's own
  // repository/manager when called standalone.
  async ensureWorkOrderAssignment(userId: string, workOrderId: string, manager?: EntityManager): Promise<void> {
    const runner = manager ?? this.repository.manager;
    try {
      await runner.query(
        `INSERT INTO hr.work_assignments (user_id, work_order_id, is_primary, notes, assigned_at)
         VALUES ($1, $2, false, 'Auto-created from ad-hoc check-in', now())
         ON CONFLICT DO NOTHING`,
        [userId, workOrderId],
      );
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateWorkAssignmentDto): Promise<WorkAssignment | null> {
    try {
      await this.repository.update({ id }, dto);
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    try {
      await this.repository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
