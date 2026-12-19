import 'dotenv/config';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { Client } from 'pg';
import { DataSource, Repository } from 'typeorm';
import { BadRequestException } from '@nestjs/common';
import { WorkOrderService } from './work-orders.service';
import { WorkOrder } from './entities/work-order.entity';
import { WorkOrderQuotation } from './entities/work-order-quotation.entity';
import { Quotation } from '../sales/quotations/entities/quotation.entity';
import { ScheduledJob } from './scheduling/entities/scheduled-job.entity';
import { WorkSession } from '../work-sessions/entities/work-session.entity';
import { WorkProgressUpdate } from '../work-progress/entities/work-progress-update.entity';
import { WorkAssignment } from '../work-assignments/entities/work-assignment.entity';
import { TeamMember } from '../team-members/entities/team-member.entity';
import { WorkOrderType, WorkOrderPriority, WorkOrderStatus } from './dto/create-work-order.dto';
import { ScheduledJobStatus } from './scheduling/dto/create-scheduled-job.dto';

// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirements 1 (Multiple Quotations per Work Order) and 3.2 (Automatic
// Scheduled Job Cancellation): both need real foreign-key/unique-constraint
// behavior (duplicate-pair rejection, FK violations, real transaction
// rollback) that a plain in-memory fake cannot genuinely prove -- same
// reasoning as every other *.transaction.integration.spec.ts file already
// in this codebase (see app-attendance's own, or suppliers'). A disposable,
// uniquely-named scratch Postgres database is created in before() and
// dropped in after() unconditionally -- never cirrus_db.
//
// The reduced schema below is a hand-built subset of the real
// operations.work_orders / operations.work_order_quotations /
// operations.scheduled_jobs / sales.quotations / hr.work_sessions /
// hr.work_assignments / hr.work_progress_updates / core.users tables --
// exactly the columns WorkOrderService's own attachProgress/
// attachTechnicians/attachQuotations/cancelScheduledJobsForWorkOrder
// code paths actually read or write, cross-checked against each real
// entity file directly before writing this.

const SCRATCH_DB = `cirrus_test_woquotsched_${randomUUID().replace(/-/g, '').slice(0, 12)}`;

const connectionBase = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
};

let dataSource: DataSource;
let service: WorkOrderService;
let workOrderRepo: Repository<WorkOrder>;
let quotationRepo: Repository<Quotation>;
let scheduledJobRepo: Repository<ScheduledJob>;

// claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
// Order Integration"), Section 7: this spec's own reduced schema (see the
// top-of-file comment) never created operations.job_systems/job_actions,
// and none of this file's own tests set jobSystemId/jobSystem on a
// create()/update() call (confirmed by grepping this file) --
// resolveClassificationPatch() short-circuits to `{}` without touching
// jobSystemsService/jobActionsService whenever both inputs are undefined,
// so these constructor args are never actually exercised here. Passed as
// typed stubs (not real services against this scratch DB, which has no
// matching tables) purely to satisfy the constructor's signature.
//
// claude_prompt.txt ("Backend Fix -- Work Order Legacy Column Mapping &
// Vessel Abbreviation DTO"), Issue 1: WorkOrderService's constructor no
// longer takes a WorkType repository (operations.work_types, which that
// legacy bridge read, is dropped by the already-executed
// 1796208000000-RetireLegacyWorkOrderClassification) -- the stub for it
// is removed, not merely left unused.
function makeService(): WorkOrderService {
  const unusedJobSystemsService = {} as unknown as import('../job-classifications/job-systems.service').JobSystemsService;
  const unusedJobActionsService = {} as unknown as import('../job-classifications/job-actions.service').JobActionsService;
  return new WorkOrderService(
    dataSource.getRepository(WorkOrder),
    dataSource.getRepository(WorkSession),
    dataSource.getRepository(WorkProgressUpdate),
    dataSource.getRepository(WorkAssignment),
    dataSource.getRepository(TeamMember),
    dataSource,
    unusedJobSystemsService,
    unusedJobActionsService,
  );
}

let woSeq = 0;
async function makeWorkOrder(overrides: Partial<WorkOrder> = {}): Promise<WorkOrder> {
  woSeq += 1;
  return workOrderRepo.save(
    workOrderRepo.create({
      number: overrides.number ?? `WO-${woSeq}`,
      title: 'Test Work Order',
      type: WorkOrderType.OTHER,
      priority: WorkOrderPriority.MEDIUM,
      status: WorkOrderStatus.OPEN,
      projectId: randomUUID(),
      scheduleStart: '2026-01-01',
      scheduleEnd: '2026-01-02',
      billable: false,
      createdBy: randomUUID(),
      ...overrides,
    }),
  );
}

async function makeQuotation(): Promise<Quotation> {
  return quotationRepo.save(quotationRepo.create({ number: `Q-${randomUUID()}`, issueDate: '2026-01-01', status: 'draft', subtotal: '0' }));
}

async function makeScheduledJob(workOrderId: string | null, status = ScheduledJobStatus.SCHEDULED): Promise<ScheduledJob> {
  return scheduledJobRepo.save(
    scheduledJobRepo.create({
      jobNumber: `SJ-${randomUUID()}`,
      title: 'Test Scheduled Job',
      jobType: 'dispatch',
      priority: 'medium',
      status,
      scheduledDate: '2026-01-01',
      workOrderId,
      createdBy: randomUUID(),
    }),
  );
}

before(async () => {
  const admin = new Client({ ...connectionBase, database: process.env.DB_DATABASE });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${SCRATCH_DB}"`);
  } finally {
    await admin.end();
  }

  const schema = new Client({ ...connectionBase, database: SCRATCH_DB });
  await schema.connect();
  try {
    await schema.query(`
      CREATE EXTENSION IF NOT EXISTS pgcrypto;
      CREATE SCHEMA operations;
      CREATE SCHEMA sales;
      CREATE SCHEMA hr;
      CREATE SCHEMA core;

      CREATE TABLE core.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL DEFAULT 'x');

      CREATE TABLE sales.quotations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        number text NOT NULL,
        client_id uuid,
        customer_name text,
        issue_date date NOT NULL,
        valid_until date,
        status varchar NOT NULL,
        subtotal numeric(14,2) NOT NULL,
        discount_type varchar,
        discount_value numeric(14,2),
        tax_rate numeric(5,2),
        discount_amount numeric(14,2),
        tax_amount numeric(14,2),
        total numeric(14,2),
        currency char(3) NOT NULL DEFAULT 'THB',
        notes text,
        terms text,
        converted_to_invoice_id uuid,
        project_id uuid,
        vessel_id uuid,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        created_by uuid,
        external_groups jsonb NOT NULL DEFAULT '[]'::jsonb,
        ctl_items jsonb NOT NULL DEFAULT '[]'::jsonb,
        parts_subtotal numeric(14,2) NOT NULL DEFAULT 0,
        shipping_total numeric(14,2) NOT NULL DEFAULT 0,
        import_tax_total numeric(14,2) NOT NULL DEFAULT 0,
        ctl_total numeric(14,2) NOT NULL DEFAULT 0,
        sent_at timestamptz,
        accepted_at timestamptz,
        description text,
        location text,
        company_id uuid,
        revised_from_id uuid
      );

      CREATE TABLE operations.work_orders (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        number text NOT NULL UNIQUE,
        title text NOT NULL,
        description text,
        type varchar NOT NULL,
        -- claude_prompt.txt ("Phase 1 — Work Order Job Classification
        -- Database Schema & Migration"): WorkOrder's entity declares
        -- these two (job-systems.entity.ts, not used by any code path
        -- this test exercises) -- TypeORM's INSERT includes every mapped
        -- column regardless, so this hand-built scratch schema needs them
        -- too, or every save() in this file errors with "column ...
        -- does not exist". Nullable, matching the real migration
        -- (1796207000000-WorkOrderJobClassification) exactly; unrelated
        -- to what this file actually tests (Requirements 1 and 3.2).
        -- claude_prompt.txt ("Backend Fix -- Work Order Legacy Column
        -- Mapping & Vessel Abbreviation DTO"), Issue 1: job_system and
        -- work_type_id columns removed from this scratch schema too --
        -- the entity no longer maps either, and the real
        -- operations.work_orders table no longer has them either (dropped
        -- by the already-executed 1796208000000-
        -- RetireLegacyWorkOrderClassification), so this scratch schema
        -- now matches the real, current table shape.
        job_system_id uuid,
        job_action_id uuid,
        job_code text,
        priority varchar NOT NULL,
        status varchar NOT NULL,
        asset_id uuid,
        project_id uuid NOT NULL,
        assigned_to uuid,
        requested_by uuid,
        schedule_start date NOT NULL,
        schedule_end date NOT NULL,
        billable boolean NOT NULL DEFAULT false,
        completed_date date,
        estimated_hours numeric(6,2),
        actual_hours numeric(6,2),
        estimated_cost numeric(14,2),
        actual_cost numeric(14,2),
        notes text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        created_by uuid NOT NULL
      );

      CREATE TABLE operations.work_order_quotations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        work_order_id uuid NOT NULL REFERENCES operations.work_orders(id) ON DELETE CASCADE,
        quotation_id uuid NOT NULL REFERENCES sales.quotations(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_work_order_quotations_pair UNIQUE (work_order_id, quotation_id)
      );

      CREATE TABLE operations.scheduled_jobs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        job_number text NOT NULL,
        title text NOT NULL,
        description text,
        job_type text NOT NULL,
        priority varchar NOT NULL,
        status varchar NOT NULL,
        scheduled_date date NOT NULL,
        scheduled_start_time timestamptz,
        scheduled_end_time timestamptz,
        actual_start_time timestamptz,
        actual_end_time timestamptz,
        completion_notes text,
        location text,
        client_id uuid,
        client_name text,
        project_id uuid,
        required_skills text[],
        required_equipment text[],
        recurring_pattern text,
        work_order_id uuid REFERENCES operations.work_orders(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        created_by uuid NOT NULL
      );

      CREATE TABLE hr.work_sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL,
        project_id uuid,
        work_order_id uuid,
        scheduled_job_id uuid,
        task_id uuid,
        status varchar NOT NULL,
        check_in_at timestamptz NOT NULL,
        started_at timestamptz,
        check_in_selfie_storage_key text,
        check_in_latitude numeric(9,6),
        check_in_longitude numeric(9,6),
        check_in_accuracy numeric(8,2),
        check_out_at timestamptz,
        checkout_type varchar NOT NULL DEFAULT 'manual',
        check_out_selfie_storage_key text,
        check_out_latitude numeric(9,6),
        check_out_longitude numeric(9,6),
        check_out_accuracy numeric(8,2),
        job_status_at_checkout text,
        duration_minutes numeric(8,2),
        notes text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        created_by uuid NOT NULL
      );

      CREATE TABLE hr.work_assignments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL,
        project_id uuid,
        work_order_id uuid,
        scheduled_job_id uuid,
        task_id uuid,
        is_primary boolean NOT NULL DEFAULT false,
        assignment_role text,
        notes text,
        assigned_at timestamptz NOT NULL DEFAULT now(),
        assigned_by uuid,
        created_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE hr.work_progress_updates (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL,
        project_id uuid,
        work_order_id uuid,
        scheduled_job_id uuid,
        task_id uuid,
        progress_percent smallint,
        status text,
        notes text,
        occurred_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        created_by uuid NOT NULL
      );
    `);
  } finally {
    await schema.end();
  }

  dataSource = new DataSource({
    type: 'postgres',
    host: connectionBase.host,
    port: connectionBase.port,
    username: connectionBase.user,
    password: connectionBase.password,
    database: SCRATCH_DB,
    entities: [WorkOrder, WorkOrderQuotation, Quotation, ScheduledJob, WorkSession, WorkProgressUpdate, WorkAssignment, TeamMember],
    synchronize: false,
  });
  await dataSource.initialize();
  workOrderRepo = dataSource.getRepository(WorkOrder);
  quotationRepo = dataSource.getRepository(Quotation);
  scheduledJobRepo = dataSource.getRepository(ScheduledJob);
  service = makeService();
});

after(async () => {
  try {
    await dataSource?.destroy();
  } catch {
    // ignored -- cleanup below must still run
  }
  const admin = new Client({ ...connectionBase, database: process.env.DB_DATABASE });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS "${SCRATCH_DB}"`);
  } finally {
    await admin.end();
  }
});

// =====================================================================
// Requirement 1: Multiple Quotations per Work Order
// =====================================================================

test('Req 1: creating and retrieving multiple quotation associations', async () => {
  const wo = await makeWorkOrder();
  const q1 = await makeQuotation();
  const q2 = await makeQuotation();

  await service.syncQuotations(wo.id, [q1.id, q2.id]);

  const found = await service.findOne(wo.id);
  assert.deepEqual(new Set(found?.quotationIds), new Set([q1.id, q2.id]));
});

test('Req 1: adding and removing associations in a later call', async () => {
  const wo = await makeWorkOrder();
  const q1 = await makeQuotation();
  const q2 = await makeQuotation();
  const q3 = await makeQuotation();

  await service.syncQuotations(wo.id, [q1.id, q2.id]);
  await service.syncQuotations(wo.id, [q2.id, q3.id]); // drop q1, add q3, keep q2

  const found = await service.findOne(wo.id);
  assert.deepEqual(new Set(found?.quotationIds), new Set([q2.id, q3.id]));
});

test('Req 1: duplicate association handling -- the same id submitted twice collapses to one link, no error', async () => {
  const wo = await makeWorkOrder();
  const q1 = await makeQuotation();

  await service.syncQuotations(wo.id, [q1.id, q1.id]);

  const links = await dataSource.getRepository(WorkOrderQuotation).find({ where: { workOrderId: wo.id } });
  assert.equal(links.length, 1);
});

test('Req 1: one quotation can be associated with multiple work orders', async () => {
  const woA = await makeWorkOrder();
  const woB = await makeWorkOrder();
  const q1 = await makeQuotation();

  await service.syncQuotations(woA.id, [q1.id]);
  await service.syncQuotations(woB.id, [q1.id]);

  const links = await dataSource.getRepository(WorkOrderQuotation).find({ where: { quotationId: q1.id } });
  assert.equal(links.length, 2);
});

test('Req 1: an invalid quotationId is rejected before any row is written', async () => {
  const wo = await makeWorkOrder();
  await assert.rejects(() => service.syncQuotations(wo.id, [randomUUID()]), BadRequestException);
  const links = await dataSource.getRepository(WorkOrderQuotation).find({ where: { workOrderId: wo.id } });
  assert.equal(links.length, 0);
});

test('Req 1: an invalid work-order id causes a real FK violation that rolls back -- no row is left behind (transaction rollback on failure)', async () => {
  const q1 = await makeQuotation();
  const bogusWorkOrderId = randomUUID();

  await assert.rejects(() => service.syncQuotations(bogusWorkOrderId, [q1.id]));

  const links = await dataSource.getRepository(WorkOrderQuotation).find({ where: { quotationId: q1.id } });
  assert.equal(links.length, 0, 'no work_order_quotations row should exist for a work order that was never actually inserted');
});

test('Req 1: existing work-order behavior (scalar field update) is unaffected when quotationIds is never touched', async () => {
  const wo = await makeWorkOrder({ title: 'Original Title' });
  const updated = await service.update(wo.id, { title: 'Renamed Title' } as never);
  assert.equal(updated?.title, 'Renamed Title');
  assert.deepEqual(updated?.quotationIds, []);
});

// =====================================================================
// Requirement 3.2: Automatic Scheduled Job Cancellation
// =====================================================================

test('Req 3.2: cancelling a work order with multiple scheduled jobs cancels all of them', async () => {
  const wo = await makeWorkOrder();
  const j1 = await makeScheduledJob(wo.id);
  const j2 = await makeScheduledJob(wo.id);

  await service.update(wo.id, { status: WorkOrderStatus.CANCELLED } as never);

  const jobs = await scheduledJobRepo.find({ where: { workOrderId: wo.id } });
  const byId = new Map(jobs.map((j) => [j.id, j]));
  assert.equal(byId.get(j1.id)?.status, ScheduledJobStatus.CANCELLED);
  assert.equal(byId.get(j2.id)?.status, ScheduledJobStatus.CANCELLED);
});

test('Req 3.2: only jobs that have NOT checked in are cancelled -- a checked-in job keeps its existing status', async () => {
  const wo = await makeWorkOrder();
  const notCheckedIn = await makeScheduledJob(wo.id, ScheduledJobStatus.SCHEDULED);
  const checkedIn = await makeScheduledJob(wo.id, ScheduledJobStatus.IN_PROGRESS);

  // A real hr.work_sessions row for `checkedIn` -- check_in_at is NOT NULL
  // by construction on every real row, matching work-session.entity.ts.
  await dataSource.query(
    `INSERT INTO hr.work_sessions (user_id, scheduled_job_id, status, check_in_at, created_by)
     VALUES ($1, $2, 'active', now(), $1)`,
    [randomUUID(), checkedIn.id],
  );

  await service.update(wo.id, { status: WorkOrderStatus.CANCELLED } as never);

  const jobs = await scheduledJobRepo.find({ where: { workOrderId: wo.id } });
  const byId = new Map(jobs.map((j) => [j.id, j]));
  assert.equal(byId.get(notCheckedIn.id)?.status, ScheduledJobStatus.CANCELLED);
  assert.equal(byId.get(checkedIn.id)?.status, ScheduledJobStatus.IN_PROGRESS, 'checked-in job must retain its existing status, not be cancelled');
});

test('Req 3.2: a work order with no scheduled jobs cancels cleanly (no-op cascade, no error)', async () => {
  const wo = await makeWorkOrder();
  const updated = await service.update(wo.id, { status: WorkOrderStatus.CANCELLED } as never);
  assert.equal(updated?.status, WorkOrderStatus.CANCELLED);
});

test('Req 3.2: cancelling an already-cancelled job again is a no-op -- re-cancelling the work order does not re-touch it', async () => {
  const wo = await makeWorkOrder();
  const job = await makeScheduledJob(wo.id, ScheduledJobStatus.CANCELLED);

  await service.update(wo.id, { status: WorkOrderStatus.CANCELLED } as never);

  const reloaded = await scheduledJobRepo.findOne({ where: { id: job.id } });
  assert.equal(reloaded?.status, ScheduledJobStatus.CANCELLED);
  // updatedAt should not have moved -- the candidate query excludes
  // already-cancelled jobs entirely (Not(CANCELLED)), so no UPDATE
  // statement is ever issued against this row.
  assert.equal(reloaded?.updatedAt.getTime(), job.updatedAt.getTime());
});

test('Req 3.2: the updateForProject() path applies the same cascade (every applicable cancellation path)', async () => {
  const wo = await makeWorkOrder();
  const job = await makeScheduledJob(wo.id, ScheduledJobStatus.SCHEDULED);

  await service.updateForProject(wo.id, { status: WorkOrderStatus.CANCELLED }, undefined, randomUUID());

  const reloaded = await scheduledJobRepo.findOne({ where: { id: job.id } });
  assert.equal(reloaded?.status, ScheduledJobStatus.CANCELLED);
});

test('Req 3.2: transaction rollback if the cancellation operation fails -- a failing work-order write rolls back the whole operation, scheduled jobs are untouched', async () => {
  // Forces a real DB-level failure (a UNIQUE violation on work_orders.number,
  // confirmed present in the reduced schema above) inside the SAME
  // transaction that would otherwise also run the scheduled-job
  // cancellation cascade. This proves the two are genuinely one atomic
  // unit: when ANYTHING in that transaction fails, neither the status
  // write nor the cascade's writes survive -- not just that an early
  // failure prevents the cascade from ever starting.
  const existing = await makeWorkOrder({ number: 'WO-TAKEN' });
  const wo = await makeWorkOrder();
  const job = await makeScheduledJob(wo.id, ScheduledJobStatus.SCHEDULED);

  await assert.rejects(() =>
    service.update(wo.id, { status: WorkOrderStatus.CANCELLED, number: existing.number } as never),
  );

  const reloadedJob = await scheduledJobRepo.findOne({ where: { id: job.id } });
  assert.equal(reloadedJob?.status, ScheduledJobStatus.SCHEDULED, 'the scheduled job must not have been cancelled once the transaction rolled back');
  const reloadedWo = await workOrderRepo.findOne({ where: { id: wo.id } });
  assert.equal(reloadedWo?.status, WorkOrderStatus.OPEN, 'the work order itself must not have changed status either');
});
