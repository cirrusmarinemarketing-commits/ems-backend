import 'dotenv/config';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from 'pg';

// claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
// Order Integration"), Section 7: "Legacy structure removal and
// migration behavior." Same disposable-scratch-Postgres convention as
// work-orders-quotations-and-scheduling.integration.spec.ts -- a real
// DROP TABLE/DROP COLUMN/DROP TYPE against a real database is the only
// way to genuinely prove this migration's up()/down(), the same
// reasoning that file gives for why its own FK/unique-constraint
// behavior needs a real database rather than a fake. Never run against
// cirrus_db; created and dropped here unconditionally.
//
// The SQL inlined in each test below is copied verbatim from
// 1796208000000-RetireLegacyWorkOrderClassification.ts's own up()/down()
// (and, for the "before" state, from 1796207000000-
// WorkOrderJobClassification.ts's own up()) -- not re-derived -- so a
// future edit to either migration file that isn't mirrored here will
// show up as this spec testing stale SQL, not as proof the real file
// still does what's claimed. (TypeORM migrations export a class, not a
// plain callable, so there's no cheaper way to exercise the exact same
// statements than keeping both copies in sync by inspection, same
// limitation the Phase 1 backfill spec documents for itself.)

const SCRATCH_DB = `cirrus_test_retire_legacy_${Date.now()}`;
const connectionBase = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
};

let db: Client;

before(async () => {
  const admin = new Client({ ...connectionBase, database: 'postgres' });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${SCRATCH_DB}"`);
  await admin.end();

  db = new Client({ ...connectionBase, database: SCRATCH_DB });
  await db.connect();

  // Minimal, faithful subset of the live schema (database/schema_dump_63
  // (with_data).sql) -- only what this migration pair touches, same
  // "hand-built subset" convention the quotations/scheduling integration
  // spec already established for this codebase.
  await db.query(`
    CREATE SCHEMA operations;
    CREATE SCHEMA core;
    CREATE EXTENSION IF NOT EXISTS pgcrypto;

    CREATE OR REPLACE FUNCTION core.set_updated_at() RETURNS trigger AS $$
    BEGIN
      NEW.updated_at = now();
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TYPE operations.job_system AS ENUM (
      'others','electrical_electronic','generator_power','water_maker',
      'plumbing','cooling','cleaning','engine_room_pumps_auxiliary'
    );
    CREATE TYPE operations.work_nature AS ENUM (
      'service','repair','new_installation','rebuild','additional_work'
    );

    CREATE TABLE operations.work_types (
      id uuid DEFAULT gen_random_uuid() NOT NULL,
      code integer NOT NULL,
      name text NOT NULL,
      created_at timestamptz DEFAULT now() NOT NULL,
      updated_at timestamptz DEFAULT now() NOT NULL,
      CONSTRAINT work_types_pkey PRIMARY KEY (id),
      CONSTRAINT work_types_code_key UNIQUE (code),
      CONSTRAINT work_types_name_key UNIQUE (name)
    );

    CREATE TABLE operations.work_orders (
      id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
      job_system operations.job_system,
      work_nature operations.work_nature,
      work_type_id uuid
    );
    ALTER TABLE operations.work_orders
      ADD CONSTRAINT work_orders_work_type_id_fkey FOREIGN KEY (work_type_id)
      REFERENCES operations.work_types(id) ON DELETE RESTRICT;
  `);

  // --- 1796207000000-WorkOrderJobClassification's own up() (Phase 1),
  // verbatim -- job_systems/job_actions must genuinely exist before this
  // round's retirement migration runs, exactly like on a real database.
  await db.query(`
    CREATE TABLE operations.job_systems (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      code integer NOT NULL UNIQUE,
      name text NOT NULL UNIQUE,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TRIGGER trg_job_systems_set_updated_at
    BEFORE UPDATE ON operations.job_systems
    FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();
    INSERT INTO operations.job_systems (code, name) VALUES
      (0,'Others'),(1,'Electrical/Electronic'),(2,'Generator/Power'),(3,'Water Maker'),
      (4,'Plumbing'),(5,'Cooling'),(6,'Cleaning'),(7,'Engine Room/Pumps/Auxiliary');

    CREATE TABLE operations.job_actions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      code integer NOT NULL UNIQUE,
      name text NOT NULL UNIQUE,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TRIGGER trg_job_actions_set_updated_at
    BEFORE UPDATE ON operations.job_actions
    FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();
    INSERT INTO operations.job_actions (code, name) VALUES
      (1,'Service'),(2,'Repair'),(3,'New Installation'),(4,'Rebuild'),(5,'Additional Work');

    ALTER TABLE operations.work_orders
      ADD COLUMN job_system_id uuid REFERENCES operations.job_systems(id) ON DELETE RESTRICT,
      ADD COLUMN job_action_id uuid REFERENCES operations.job_actions(id) ON DELETE RESTRICT,
      ADD COLUMN job_code text;
    CREATE INDEX idx_work_orders_job_system_id ON operations.work_orders(job_system_id);
    CREATE INDEX idx_work_orders_job_action_id ON operations.work_orders(job_action_id);
  `);
});

after(async () => {
  await db.end();
  const admin = new Client({ ...connectionBase, database: 'postgres' });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS "${SCRATCH_DB}"`);
  await admin.end();
});

async function columnsOf(table: string): Promise<string[]> {
  const result = await db.query(
    `SELECT column_name FROM information_schema.columns WHERE table_schema='operations' AND table_name=$1`,
    [table],
  );
  return result.rows.map((r) => r.column_name as string);
}

test('up(): drops work_type_id, the work_types table, job_system, work_nature, and both legacy enum types -- Phase 1\'s own job_systems/job_actions/job_system_id/job_action_id are untouched', async () => {
  await db.query(`
    ALTER TABLE operations.work_orders DROP COLUMN IF EXISTS work_type_id;
    DROP TABLE IF EXISTS operations.work_types;
    ALTER TABLE operations.work_orders
      DROP COLUMN IF EXISTS job_system,
      DROP COLUMN IF EXISTS work_nature;
    DROP TYPE IF EXISTS operations.job_system;
    DROP TYPE IF EXISTS operations.work_nature;
  `);

  const workOrderColumns = await columnsOf('work_orders');
  assert.ok(!workOrderColumns.includes('work_type_id'));
  assert.ok(!workOrderColumns.includes('job_system'));
  assert.ok(!workOrderColumns.includes('work_nature'));
  assert.ok(workOrderColumns.includes('job_system_id'), 'Phase 1 FK column must survive this migration');
  assert.ok(workOrderColumns.includes('job_action_id'), 'Phase 1 FK column must survive this migration');

  const workTypesTable = await db.query(`SELECT to_regclass('operations.work_types') AS r`);
  assert.equal(workTypesTable.rows[0].r, null);

  const enumTypes = await db.query(`
    SELECT typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'operations' AND typname IN ('job_system', 'work_nature')
  `);
  assert.equal(enumTypes.rows.length, 0);

  const masterTables = await db.query(`SELECT to_regclass('operations.job_systems') AS js, to_regclass('operations.job_actions') AS ja`);
  assert.equal(masterTables.rows[0].js, 'operations.job_systems');
  assert.equal(masterTables.rows[0].ja, 'operations.job_actions');
});

test('down(): restores the legacy enum types, work_types table, and work_orders columns/FK -- structure only, per this migration\'s own documented rollback limitation', async () => {
  await db.query(`
    CREATE TYPE operations.job_system AS ENUM (
      'others','electrical_electronic','generator_power','water_maker',
      'plumbing','cooling','cleaning','engine_room_pumps_auxiliary'
    );
    CREATE TYPE operations.work_nature AS ENUM (
      'service','repair','new_installation','rebuild','additional_work'
    );
    ALTER TABLE operations.work_orders
      ADD COLUMN job_system operations.job_system,
      ADD COLUMN work_nature operations.work_nature;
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
    ALTER TABLE operations.work_orders ADD COLUMN work_type_id uuid;
    ALTER TABLE operations.work_orders
      ADD CONSTRAINT work_orders_work_type_id_fkey FOREIGN KEY (work_type_id)
      REFERENCES operations.work_types(id) ON DELETE RESTRICT;
  `);

  const workOrderColumns = await columnsOf('work_orders');
  assert.ok(workOrderColumns.includes('work_type_id'));
  assert.ok(workOrderColumns.includes('job_system'));
  assert.ok(workOrderColumns.includes('work_nature'));

  const workTypesTable = await db.query(`SELECT to_regclass('operations.work_types') AS r`);
  assert.equal(workTypesTable.rows[0].r, 'operations.work_types');

  const fk = await db.query(`SELECT conname FROM pg_constraint WHERE conname = 'work_orders_work_type_id_fkey'`);
  assert.equal(fk.rows.length, 1);

  // Confirms the FK is REAL, not cosmetic -- inserting a work_type_id
  // that doesn't exist in the restored work_types table is rejected,
  // exactly as it was before this migration ever ran.
  await assert.rejects(
    () => db.query(`INSERT INTO operations.work_orders (work_type_id) VALUES ('00000000-0000-0000-0000-000000000000')`),
    /violates foreign key constraint/,
  );
});
