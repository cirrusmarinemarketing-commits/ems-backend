import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { WorkOrderService } from './work-orders.service';
import { WorkOrder } from './entities/work-order.entity';
import { WorkOrderPriority, WorkOrderStatus, WorkOrderType } from './dto/create-work-order.dto';
import type { CreateWorkOrderDto } from './dto/create-work-order.dto';
import type { UpdateWorkOrderDto } from './dto/update-work-order.dto';
import type { JobSystemMaster } from '../job-classifications/entities/job-system.entity';
import type { JobActionMaster } from '../job-classifications/entities/job-action.entity';

// claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
// Order Integration"), Section 7: "Work Order creation with both
// classification IDs," "Work Order updates and classification
// validation," "Work Order list and detail responses," "Existing Work
// Order classification preservation." This repo's own established
// "plain fakes, no mocking library" convention (suppliers.service.spec.ts,
// quotations.service.spec.ts) -- a Map-backed fake WorkOrder repository
// plus hand-typed fake JobSystemsService/JobActionsService, none of it a
// real database. Real FK/unique-constraint enforcement is a DB-level fact
// already specified by Phase 1's own migration SQL and is out of reach
// here, same documented limitation suppliers.service.spec.ts states for
// its own fakes.
//
// claude_prompt.txt ("Backend Fix -- Work Order Legacy Column Mapping &
// Vessel Abbreviation DTO"), Issue 1: updated for the entity/service
// changes that round made -- WorkOrder no longer has jobSystem/workTypeId
// columns, WorkOrderService's constructor no longer takes a WorkType
// repository, and createForProject()/CreateWorkOrderForProjectInput no
// longer accept workTypeId at all (operations.work_types, which that
// legacy bridge read, is dropped by the already-executed
// 1796208000000-RetireLegacyWorkOrderClassification). The fake WorkType
// repository and its "legacy workTypeId bridges to job_systems" test were
// removed accordingly, not merely adjusted.
//
// claude_prompt.txt ("Complete Work Order Job Classification Migration
// -- Backend & Frontend"), section 2.2: the legacy `jobSystem` enum
// bridge is now removed too (CreateWorkOrderDto/UpdateWorkOrderDto no
// longer have a `jobSystem` field at all, and the `JobSystem` enum itself
// no longer exists). The three tests below that exercised that bridge
// ("DEPRECATED legacy jobSystem enum...", "legacy jobSystem is silently
// ignored...", "both jobSystemId and the legacy jobSystem are sent...")
// are removed -- there is nothing left for them to exercise. Every
// remaining test in this file already used jobSystemId/jobActionId only.

function makeJobSystemRow(overrides: Partial<JobSystemMaster> = {}): JobSystemMaster {
  return { id: randomUUID(), code: 0, name: 'Others', isActive: true, createdAt: new Date(), updatedAt: new Date(), ...overrides } as JobSystemMaster;
}

function makeJobActionRow(overrides: Partial<JobActionMaster> = {}): JobActionMaster {
  return { id: randomUUID(), code: 1, name: 'Service', isActive: true, createdAt: new Date(), updatedAt: new Date(), ...overrides } as JobActionMaster;
}

function makeFakeJobSystemsService(rows: JobSystemMaster[]) {
  return {
    findOne: async (id: string) => {
      const row = rows.find((r) => r.id === id);
      if (!row) throw new NotFoundException(`Job System ${id} not found`);
      return row;
    },
    findByCode: async (code: number) => rows.find((r) => r.code === code) ?? null,
    assertActiveForWorkOrder: async (id: string) => {
      const row = rows.find((r) => r.id === id);
      if (!row) throw new NotFoundException(`Job System ${id} not found`);
      if (!row.isActive) throw new BadRequestException(`Job System ${id} is not active and cannot be assigned to a Work Order`);
      return row;
    },
  } as unknown as import('../job-classifications/job-systems.service').JobSystemsService;
}

function makeFakeJobActionsService(rows: JobActionMaster[]) {
  return {
    findOne: async (id: string) => {
      const row = rows.find((r) => r.id === id);
      if (!row) throw new NotFoundException(`Job Action ${id} not found`);
      return row;
    },
    findByCode: async (code: number) => rows.find((r) => r.code === code) ?? null,
    assertActiveForWorkOrder: async (id: string) => {
      const row = rows.find((r) => r.id === id);
      if (!row) throw new NotFoundException(`Job Action ${id} not found`);
      if (!row.isActive) throw new BadRequestException(`Job Action ${id} is not active and cannot be assigned to a Work Order`);
      return row;
    },
  } as unknown as import('../job-classifications/job-actions.service').JobActionsService;
}

function baseCreateDto(overrides: Partial<CreateWorkOrderDto> = {}): CreateWorkOrderDto {
  return {
    number: 'WO-1',
    title: 'Test Work Order',
    type: WorkOrderType.OTHER,
    projectId: randomUUID(),
    scheduleStart: '2026-01-01',
    scheduleEnd: '2026-01-02',
    createdBy: randomUUID(),
    ...overrides,
  } as CreateWorkOrderDto;
}

// Builds a WorkOrderService wired entirely to in-memory fakes -- a single
// Map backs the WorkOrder "table" so create()/update()/findOne() all see
// a consistent row, exactly like a real repository would.
function makeService(opts: { jobSystems?: JobSystemMaster[]; jobActions?: JobActionMaster[] } = {}) {
  const jobSystems = opts.jobSystems ?? [];
  const jobActions = opts.jobActions ?? [];
  const rows = new Map<string, WorkOrder>();
  let saveCount = 0;

  // Mimics a real nullable Postgres column: a key the caller never set
  // reads back as `null`, not `undefined`, exactly like a real row would
  // after an INSERT that omits a nullable column.
  function withNullableDefaults(entity: Partial<WorkOrder>): WorkOrder {
    return {
      jobSystemId: null,
      jobActionId: null,
      ...entity,
    } as WorkOrder;
  }

  const workOrderTable = {
    create: (partial: Partial<WorkOrder>) => withNullableDefaults(partial),
    save: async (entity: WorkOrder) => {
      saveCount++;
      const withId = withNullableDefaults({ ...entity, id: entity.id ?? randomUUID() });
      rows.set(withId.id, withId);
      return withId;
    },
    update: async (criteria: { id: string }, patch: Partial<WorkOrder>) => {
      const existing = rows.get(criteria.id);
      if (existing) rows.set(criteria.id, { ...existing, ...patch });
    },
    findOne: async ({ where }: { where: { id: string } }) => rows.get(where.id) ?? null,
    find: async () => [...rows.values()],
  };
  const workOrderRepository = workOrderTable as unknown as import('typeorm').Repository<WorkOrder>;

  const manager = {
    getRepository: (entity: unknown) => {
      if (entity === WorkOrder) return workOrderTable;
      return { find: async () => [] };
    },
  };
  const dataSource = {
    transaction: async (cb: (m: typeof manager) => Promise<unknown>) => cb(manager),
    getRepository: (entity: unknown) => manager.getRepository(entity),
  } as unknown as import('typeorm').DataSource;

  const noneRepo = { findOne: async () => null, find: async () => [] };

  const service = new WorkOrderService(
    workOrderRepository,
    noneRepo as unknown as import('typeorm').Repository<import('../work-sessions/entities/work-session.entity').WorkSession>,
    noneRepo as unknown as import('typeorm').Repository<import('../work-progress/entities/work-progress-update.entity').WorkProgressUpdate>,
    noneRepo as unknown as import('typeorm').Repository<import('../work-assignments/entities/work-assignment.entity').WorkAssignment>,
    noneRepo as unknown as import('typeorm').Repository<import('../team-members/entities/team-member.entity').TeamMember>,
    dataSource,
    makeFakeJobSystemsService(jobSystems),
    makeFakeJobActionsService(jobActions),
  );
  return { service, rows, getSaveCount: () => saveCount };
}

test('create(): a direct, active jobSystemId is validated, stored, and attached back as jobSystemInfo', async () => {
  const activeSystem = makeJobSystemRow({ code: 2, name: 'Generator/Power' });
  const { service } = makeService({ jobSystems: [activeSystem] });
  const result = await service.create(baseCreateDto({ jobSystemId: activeSystem.id }));
  assert.equal(result.jobSystemId, activeSystem.id);
  assert.deepEqual(result.jobSystemInfo, { id: activeSystem.id, code: 2, name: 'Generator/Power', isActive: true });
});

test('create(): a direct jobSystemId pointing at an INACTIVE Job System is rejected, no Work Order row is created', async () => {
  const inactiveSystem = makeJobSystemRow({ isActive: false });
  const { service, getSaveCount } = makeService({ jobSystems: [inactiveSystem] });
  await assert.rejects(() => service.create(baseCreateDto({ jobSystemId: inactiveSystem.id })), BadRequestException);
  assert.equal(getSaveCount(), 0, 'rejecting the classification must happen before any write');
});

test('create(): a nonexistent jobSystemId 404s', async () => {
  const { service } = makeService();
  await assert.rejects(() => service.create(baseCreateDto({ jobSystemId: randomUUID() })), NotFoundException);
});

test('update(): omitting jobSystemId/jobActionId entirely leaves the existing classification untouched', async () => {
  const system = makeJobSystemRow();
  const { service } = makeService({ jobSystems: [system] });
  const created = await service.create(baseCreateDto({ jobSystemId: system.id }));
  const updated = await service.update(created.id, { title: 'Renamed' } as UpdateWorkOrderDto);
  assert.equal(updated!.jobSystemId, system.id, 'classification must be preserved across an unrelated field update');
  assert.equal(updated!.title, 'Renamed');
});

test('update(): an explicit jobActionId change is validated and applied independently of jobSystemId', async () => {
  const system = makeJobSystemRow();
  const action = makeJobActionRow({ code: 2, name: 'Repair' });
  const { service } = makeService({ jobSystems: [system], jobActions: [action] });
  const created = await service.create(baseCreateDto({ jobSystemId: system.id }));
  const updated = await service.update(created.id, { jobActionId: action.id } as UpdateWorkOrderDto);
  assert.equal(updated!.jobSystemId, system.id, 'unrelated jobSystemId must stay as-is');
  assert.equal(updated!.jobActionId, action.id);
  assert.deepEqual(updated!.jobActionInfo, { id: action.id, code: 2, name: 'Repair', isActive: true });
});

test('update(): rejects an inactive jobActionId, existing classification unchanged', async () => {
  const system = makeJobSystemRow();
  const inactiveAction = makeJobActionRow({ isActive: false });
  const { service } = makeService({ jobSystems: [system], jobActions: [inactiveAction] });
  const created = await service.create(baseCreateDto({ jobSystemId: system.id }));
  await assert.rejects(() => service.update(created.id, { jobActionId: inactiveAction.id } as UpdateWorkOrderDto), BadRequestException);
  const reread = await service.findOne(created.id);
  assert.equal(reread!.jobActionId, null, 'the rejected change must never have been applied');
});

test('update(): explicit jobSystemId: null clears an existing classification', async () => {
  const system = makeJobSystemRow();
  const { service } = makeService({ jobSystems: [system] });
  const created = await service.create(baseCreateDto({ jobSystemId: system.id }));
  const updated = await service.update(created.id, { jobSystemId: null } as UpdateWorkOrderDto);
  assert.equal(updated!.jobSystemId, null);
  assert.equal(updated!.jobSystemInfo, null);
});

// claude_prompt.txt ("Backend Fix -- Work Order Legacy Column Mapping &
// Vessel Abbreviation DTO"), Issue 1 regression test: replaces the removed
// "legacy workTypeId bridges to job_systems" test above -- that bridge
// read operations.work_types, which 1796208000000-
// RetireLegacyWorkOrderClassification drops entirely, so it no longer
// exists at all. createForProject() must create a Work Order correctly
// using only jobSystemId/jobActionId, with no workTypeId input accepted
// and no attempt to write a work_type_id column (the exact 42703 this
// task's Issue 1 reports).
test('createForProject(): creates a Work Order using only jobSystemId/jobActionId -- no workTypeId input, no work_type_id column write', async () => {
  const plumbingMaster = makeJobSystemRow({ code: 4, name: 'Plumbing' });
  const { service } = makeService({ jobSystems: [plumbingMaster] });
  const result = await service.createForProject(
    {
      projectId: randomUUID(),
      createdBy: randomUUID(),
      title: 'Project WO',
      jobSystemId: plumbingMaster.id,
      scheduleStart: '2026-01-01',
      scheduleEnd: '2026-01-02',
      priority: WorkOrderPriority.MEDIUM,
      status: WorkOrderStatus.OPEN,
    },
    undefined,
    randomUUID(),
  );
  assert.equal(result.jobSystemId, plumbingMaster.id);
  assert.equal((result as unknown as Record<string, unknown>).workTypeId, undefined, 'workTypeId must never be echoed back -- the column is gone');
});

test('findOne(): a Work Order created before Phase 1 (jobSystemId/jobActionId both null) reports jobSystemInfo/jobActionInfo as null, not an error', async () => {
  const { service } = makeService();
  const created = await service.create(baseCreateDto());
  const found = await service.findOne(created.id);
  assert.equal(found!.jobSystemInfo, null);
  assert.equal(found!.jobActionInfo, null);
});
