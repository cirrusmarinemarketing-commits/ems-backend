import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Phase 1 — Work Order Job Classification Database
// Schema & Migration"): replaces the Work Order's existing `job_system`/
// `work_nature` ENUM columns with relational Master Tables
// (operations.job_systems / operations.job_actions), while KEEPING the
// existing enum columns in place this phase (section 6) -- this is a
// pure additive schema change, no data loss, no removal.
//
// --- Section 1 findings (read-only inspection, done before writing
// this file -- not assumed) ---
//
// `operations.work_orders` (live schema, database/schema_dump_63(with_data).sql,
// line ~8787): carries `job_system operations.job_system` and
// `work_nature operations.work_nature` (both nullable enum columns),
// plus `work_type_id uuid` (FK -> operations.work_types, ON DELETE
// RESTRICT) and `progress smallint`. The WorkOrder TypeORM entity
// (work-orders/entities/work-order.entity.ts) only declares `jobSystem`
// (plain `varchar`, not even typed as the DB enum) and `workTypeId` --
// it does NOT declare `workNature` or `progress` at all, confirming the
// entity was already out of sync with the live schema before this round
// (a pre-existing gap, not something this migration needs to fix: this
// phase only ADDS new columns/entities, it does not reconcile that gap).
//
// Neither `operations.job_system` nor `operations.work_nature` (the TWO
// ENUM TYPES, not just values) is created by ANY migration in this
// repository's history (confirmed: grepped every file under
// migrations/ and migrations_applied/ for both identifiers -- zero
// hits). Exactly like the Stock Adjustment lifecycle triggers found in
// an earlier round, these are out-of-band database objects this repo's
// tracked history has no record of creating. This migration does not
// create or alter either type -- it only READS the existing `job_system`/
// `work_nature` COLUMN VALUES on work_orders (already live, whatever
// created them) to backfill the new FK columns below. Nothing about
// their existence depends on this migration, and nothing in this
// migration's down() needs to (or safely could) undo their creation.
//
// Current application-code dependency on each existing enum (why BOTH
// must stay, for now, per section 6):
//   - `job_system`: a LIVE, actively-used field.
//     CreateWorkOrderDto/UpdateWorkOrderDto (work-orders/dto/*.ts) both
//     declare `jobSystem?: JobSystem | null` (validated via `@IsEnum`),
//     and the WorkOrder entity maps the column. Dropping the column or
//     type now would break the current, deployed /work-orders create/
//     update routes outright.
//   - `work_nature`: by contrast, grepping the ENTIRE apps/ems-api/src
//     tree for `work_nature`/`workNature` finds NOTHING outside this
//     migration and the live schema itself -- no DTO field, no entity
//     column, no service logic anywhere reads or writes it. It is a
//     DB-only column with zero current application dependency. Flagged
//     explicitly in the final report as the one enum of the two that
//     could safely be retired sooner than `job_system`, once the
//     Backend implementation phase actually switches reads/writes over
//     to job_action_id -- but this phase does not remove it either,
//     since the task's own scope (section 8) is schema-and-backfill
//     only, not a removal phase for either column.
//
// `operations.work_types` (the one existing Master Table already in
// this schema) is the explicit structural precedent this migration
// follows for `job_systems`/`job_actions`: same column shape (id/code/
// name/created_at/updated_at), same UNIQUE(code) + UNIQUE(name)
// constraints, same `core.set_updated_at()` trigger convention (used by
// every other timestamped table in this schema, confirmed via a
// schema-wide grep, not just this one table) -- with `is_active`
// added, since the task explicitly asks for it here and `work_types`
// itself has no such column (a deliberate difference this task states,
// not an inconsistency to "fix"). Striking coincidence worth noting:
// `work_types` was ALREADY seeded, in an earlier round, with the exact
// same 8 codes/names this task now asks for `job_systems` -- i.e.
// `work_types`/`work_type_id` appears to be a prior, differently-named
// attempt at this same "Job System" classification concept. This
// migration does not touch `work_types`/`work_type_id` at all (out of
// this phase's scope, and the live WorkOrder entity still maps it) --
// noted here and in the report as a redundancy for the Backend
// implementation phase to resolve, not something to silently merge now.
//
// No TypeORM relation decorators (`@ManyToOne`/`@JoinColumn`) are used
// anywhere for the new `job_system_id`/`job_action_id` columns -- a
// repo-wide grep found only 1 of this project's 112 existing
// `*.entity.ts` files uses them at all; every other foreign key in this
// schema (including `work_type_id` itself) is a plain `@Column({ type:
// 'uuid' })`, with joins resolved by hand in service-layer raw SQL, not
// the TypeORM relations layer. Followed exactly here, per this task's
// own "follow existing project conventions for ... Foreign Key
// relationships" instruction.
export class WorkOrderJobClassification1796207000000 implements MigrationInterface {
  name = 'WorkOrderJobClassification1796207000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- Section 2: Master Tables ---
    await queryRunner.query(`
      CREATE TABLE operations.job_systems (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code integer NOT NULL UNIQUE,
        name text NOT NULL UNIQUE,
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_job_systems_set_updated_at
      BEFORE UPDATE ON operations.job_systems
      FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();
    `);
    // Seed order/codes match operations.job_system's own enum ordering
    // exactly (others=0 .. engine_room_pumps_auxiliary=7) -- confirmed by
    // reading the live enum definition, not assumed from the task text
    // alone, so the CASE mapping in the backfill below (Section 5) lines
    // up with these rows with no ambiguity.
    await queryRunner.query(`
      INSERT INTO operations.job_systems (code, name) VALUES
        (0, 'Others'),
        (1, 'Electrical/Electronic'),
        (2, 'Generator/Power'),
        (3, 'Water Maker'),
        (4, 'Plumbing'),
        (5, 'Cooling'),
        (6, 'Cleaning'),
        (7, 'Engine Room/Pumps/Auxiliary');
    `);

    await queryRunner.query(`
      CREATE TABLE operations.job_actions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code integer NOT NULL UNIQUE,
        name text NOT NULL UNIQUE,
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_job_actions_set_updated_at
      BEFORE UPDATE ON operations.job_actions
      FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();
    `);
    // Codes match operations.work_nature's own enum ordering (service=1
    // .. additional_work=5), same reasoning as job_systems above.
    await queryRunner.query(`
      INSERT INTO operations.job_actions (code, name) VALUES
        (1, 'Service'),
        (2, 'Repair'),
        (3, 'New Installation'),
        (4, 'Rebuild'),
        (5, 'Additional Work');
    `);

    // --- Section 3: Update Work Orders ---
    // Nullable (task's own explicit instruction, "to support safe
    // backfilling of existing records") -- an existing Work Order whose
    // job_system/work_nature is itself NULL (or has no matching Master
    // row, which cannot actually happen here since every enum value has
    // one -- see Section 5) would otherwise have no value to backfill.
    // ON DELETE RESTRICT matches work_type_id's own existing FK exactly
    // -- a Master Table row in active use must not be silently
    // removable out from under real Work Orders.
    await queryRunner.query(`
      ALTER TABLE operations.work_orders
        ADD COLUMN job_system_id uuid REFERENCES operations.job_systems(id) ON DELETE RESTRICT,
        ADD COLUMN job_action_id uuid REFERENCES operations.job_actions(id) ON DELETE RESTRICT,
        ADD COLUMN job_code text;
    `);
    // Explicit indexes on both new FK columns -- the task names these
    // two specifically (section 3); work_type_id itself has no such
    // index (confirmed live), but this task is explicit here, not
    // silent, so this intentionally does not mirror that particular
    // omission.
    await queryRunner.query(`
      CREATE INDEX idx_work_orders_job_system_id ON operations.work_orders(job_system_id);
    `);
    await queryRunner.query(`
      CREATE INDEX idx_work_orders_job_action_id ON operations.work_orders(job_action_id);
    `);

    // --- Section 4: Update Vessels ---
    await queryRunner.query(`
      ALTER TABLE projects.vessels ADD COLUMN vessel_abbreviation text;
    `);

    // --- Section 5: Data Migration (existing-data backfill) ---
    // Only rows whose legacy enum column is actually non-NULL are
    // touched; a Work Order with no job_system/work_nature set today
    // stays with job_system_id/job_action_id also NULL -- "preserve
    // existing Work Order records and their classification meaning"
    // means exactly this value (including "no classification"), not
    // inventing a default.
    await queryRunner.query(`
      UPDATE operations.work_orders wo
      SET job_system_id = js.id
      FROM operations.job_systems js
      WHERE wo.job_system IS NOT NULL
        AND js.code = CASE wo.job_system::text
          WHEN 'others' THEN 0
          WHEN 'electrical_electronic' THEN 1
          WHEN 'generator_power' THEN 2
          WHEN 'water_maker' THEN 3
          WHEN 'plumbing' THEN 4
          WHEN 'cooling' THEN 5
          WHEN 'cleaning' THEN 6
          WHEN 'engine_room_pumps_auxiliary' THEN 7
        END;
    `);
    await queryRunner.query(`
      UPDATE operations.work_orders wo
      SET job_action_id = ja.id
      FROM operations.job_actions ja
      WHERE wo.work_nature IS NOT NULL
        AND ja.code = CASE wo.work_nature::text
          WHEN 'service' THEN 1
          WHEN 'repair' THEN 2
          WHEN 'new_installation' THEN 3
          WHEN 'rebuild' THEN 4
          WHEN 'additional_work' THEN 5
        END;
    `);
    // job_code is deliberately left NULL for every row, existing and
    // new -- section 8 explicitly excludes "Job Code generation" from
    // this phase; the column exists so the Backend implementation phase
    // can populate it without a further migration.
  }

  // True, full revert -- removes only what this migration's own up()
  // created. The pre-existing `job_system`/`work_nature` enum columns
  // and types are never touched by up() and so are correctly never
  // touched by down() either.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE projects.vessels DROP COLUMN vessel_abbreviation;`);

    await queryRunner.query(`DROP INDEX IF EXISTS operations.idx_work_orders_job_action_id;`);
    await queryRunner.query(`DROP INDEX IF EXISTS operations.idx_work_orders_job_system_id;`);
    await queryRunner.query(`
      ALTER TABLE operations.work_orders
        DROP COLUMN job_code,
        DROP COLUMN job_action_id,
        DROP COLUMN job_system_id;
    `);

    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_job_actions_set_updated_at ON operations.job_actions;`);
    await queryRunner.query(`DROP TABLE operations.job_actions;`);

    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_job_systems_set_updated_at ON operations.job_systems;`);
    await queryRunner.query(`DROP TABLE operations.job_systems;`);
  }
}
