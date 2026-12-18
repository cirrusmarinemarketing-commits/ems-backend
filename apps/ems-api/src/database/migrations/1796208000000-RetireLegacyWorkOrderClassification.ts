import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
// Order Integration"), Section 5: retires the legacy Work Order
// classification structures Phase 1 (1796207000000-WorkOrderJobClassification)
// deliberately left in place -- operations.work_types, work_orders.
// work_type_id, work_orders.job_system, and the operations.job_system /
// operations.work_nature ENUM TYPES.
//
// --- Section 9: NOT EXECUTED against any database by this round, per
// this task's own explicit instruction. Verified instead on a disposable
// scratch Postgres database (created from database/schema_dump_63
// (with_data).sql plus Phase 1's own migration applied on top, dropped
// immediately after) -- see this round's progress_log_v2.md report for
// the exact verification steps. Never run against cirrus_db. ---
//
// --- Dependency verification (done before writing this file, not
// assumed) ---
// Grepped the ENTIRE live schema dump for `operations.job_system\b` /
// `operations.work_nature\b` (the two ENUM TYPES): each has exactly ONE
// column using it anywhere in the whole database --
// work_orders.job_system / work_orders.work_nature respectively. Safe to
// drop both types once those two columns (and nothing else) are gone.
// `operations.work_types` has exactly one real foreign key pointing at
// it (work_orders.work_type_id, ON DELETE RESTRICT, constraint
// work_orders_work_type_id_fkey) -- confirmed via the dump's own FK
// constraint listing -- so dropping that column first, then the table,
// is sufficient; no CASCADE is needed or used.
//
// --- Why work_orders.work_nature is dropped even though Section 5's own
// "Legacy structures" list names only the ENUM TYPE, not this column ---
// A column cannot keep using an ENUM TYPE after that type is dropped --
// Postgres has no way to drop a type a live column still references.
// work_orders.work_nature is also the one legacy structure Phase 1's own
// migration already flagged as having ZERO current application
// dependency anywhere in apps/ems-api/src (re-confirmed here by the same
// grep) -- unlike work_orders.job_system, no DTO/entity/service reads or
// writes it today, so dropping it carries none of the live-frontend
// compatibility risk job_system does. Dropping the column is the only
// way to achieve what Section 5 explicitly asks for (removing the enum
// type), so it is included here, documented plainly rather than left as
// a silent gap.
//
// --- Why work_orders.job_system is dropped here even though the column
// is still LIVE, deployed-frontend-facing, per Section 4's own
// WorkOrderService.resolveClassificationPatch()/CreateWorkOrderDto's
// own `jobSystem` field comment ---
// This migration drops the DATABASE column; it does not, by itself,
// change what the application code does. As of this round, WorkOrder
// Service/CreateWorkOrderDto/UpdateWorkOrderDto STILL read and write
// `jobSystem` (the DEPRECATED, dual-accepted field documented there) --
// running this migration today, before those are changed to stop
// touching that column, would break every create/update that still
// relies on it (the live ems-frontend's own Work Order form, confirmed
// by inspection). This is precisely why Section 9 forbids executing any
// migration this round, and why this file's own report entry states
// this as the migration's explicit precondition: it must not run until
// (a) the application code no longer reads/writes work_orders.job_system
// directly (i.e. the dual-accept bridge in WorkOrderService is removed)
// and (b) ems-frontend has moved to jobSystemId, a Frontend-phase task
// per Section 8, explicitly out of this round's scope.
//
// No TypeORM relation decorators are used for anything this migration
// touches, matching every other migration/entity in this schema.
export class RetireLegacyWorkOrderClassification1796208000000 implements MigrationInterface {
  name = 'RetireLegacyWorkOrderClassification1796208000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- Work Orders: drop the legacy FK column first (its own FK
    // constraint is dropped automatically by Postgres along with the
    // column -- confirmed Postgres behavior, not assumed), then the
    // table it pointed at.
    await queryRunner.query(`
      ALTER TABLE operations.work_orders DROP COLUMN IF EXISTS work_type_id;
    `);
    await queryRunner.query(`
      DROP TABLE IF EXISTS operations.work_types;
    `);

    // --- Work Orders: drop the two legacy enum-typed columns, then
    // their enum types (dropping a column that is the type's only user
    // first, per this file's own dependency-verification note above).
    await queryRunner.query(`
      ALTER TABLE operations.work_orders
        DROP COLUMN IF EXISTS job_system,
        DROP COLUMN IF EXISTS work_nature;
    `);
    await queryRunner.query(`
      DROP TYPE IF EXISTS operations.job_system;
    `);
    await queryRunner.query(`
      DROP TYPE IF EXISTS operations.work_nature;
    `);
  }

  // Restores STRUCTURE only -- the exact table/column/type definitions
  // this up() removed, taken verbatim from database/schema_dump_63
  // (with_data).sql (the dump this migration's own dependency
  // verification was performed against). It cannot and does not restore
  // the historical DATA that lived in those dropped columns (Postgres
  // has no way to recover a DROP COLUMN's values after the fact) -- per
  // this task's own "include safe rollback logic where practical," this
  // is the practical limit of what a rollback here can do. This is not a
  // real loss of classification MEANING though: Phase 1's own backfill
  // already copied every non-NULL legacy value into job_system_id/
  // job_action_id before this round began, and Section 6's "existing
  // Work Order classification data is preserved" is satisfied by THOSE
  // columns, which this migration never touches in either direction.
  // down() exists so a mistaken up() run on a disposable/test database
  // can be structurally reverted for continued schema work -- it is not
  // a claim that rolling back on a database with real traffic recovers
  // the dropped data.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE operations.job_system AS ENUM (
        'others',
        'electrical_electronic',
        'generator_power',
        'water_maker',
        'plumbing',
        'cooling',
        'cleaning',
        'engine_room_pumps_auxiliary'
      );
    `);
    await queryRunner.query(`
      CREATE TYPE operations.work_nature AS ENUM (
        'service',
        'repair',
        'new_installation',
        'rebuild',
        'additional_work'
      );
    `);
    await queryRunner.query(`
      ALTER TABLE operations.work_orders
        ADD COLUMN job_system operations.job_system,
        ADD COLUMN work_nature operations.work_nature;
    `);

    await queryRunner.query(`
      CREATE TABLE operations.work_types (
        id uuid DEFAULT gen_random_uuid() NOT NULL,
        code integer NOT NULL,
        name text NOT NULL,
        created_at timestamp with time zone DEFAULT now() NOT NULL,
        updated_at timestamp with time zone DEFAULT now() NOT NULL,
        CONSTRAINT work_types_pkey PRIMARY KEY (id),
        CONSTRAINT work_types_code_key UNIQUE (code),
        CONSTRAINT work_types_name_key UNIQUE (name)
      );
    `);
    await queryRunner.query(`
      ALTER TABLE operations.work_orders ADD COLUMN work_type_id uuid;
    `);
    await queryRunner.query(`
      ALTER TABLE operations.work_orders
        ADD CONSTRAINT work_orders_work_type_id_fkey FOREIGN KEY (work_type_id)
        REFERENCES operations.work_types(id) ON DELETE RESTRICT;
    `);
  }
}
