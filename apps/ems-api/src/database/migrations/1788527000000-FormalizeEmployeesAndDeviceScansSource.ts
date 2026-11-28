// Phase 2 database reconciliation migration (claude_prompt.txt, PROGRESS_LOG.md
// v58-v66 / PHASE_2_FINAL_SQL_SPECIFICATION.md). Formalizes three objects that
// already exist on the live/dev database (per database/schema_dump_32.sql) but
// have no corresponding entry anywhere in tracked migration history, so a
// fresh database built from `npm run migration:run` alone would be missing
// them: core.employment_status, core.employees (with its PK/unique/FK/index/
// trigger), and hr.device_scans.source (with its CHECK constraint).
//
// Every statement below is one of the 14 catalog-validation blocks from
// PHASE_2_FINAL_SQL_SPECIFICATION.md §5, copied verbatim -- no SQL was
// reconstructed from memory or simplified. Each block independently detects
// whether its target object is absent (create it) or present (validate it
// exactly; RAISE EXCEPTION on any incompatibility, never silently repair).
// This migration is purely additive: it contains no DELETE, TRUNCATE, or
// data-rewriting UPDATE statement anywhere, and never alters an existing
// Employee Code, core.employees.user_id, or any hr.device_scans/
// hr.clock_attendance/hr.attendance_records row.
//
// down() is intentionally irreversible -- see its own comment below.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class FormalizeEmployeesAndDeviceScansSource1788527000000 implements MigrationInterface {
  name = 'FormalizeEmployeesAndDeviceScansSource1788527000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Block 1 -- PostgreSQL version gate.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF current_setting('server_version_num')::int < 110000 THEN
          RAISE EXCEPTION
            'This migration requires PostgreSQL 11 or later (server reports server_version_num=%): '
            'ALTER TABLE hr.device_scans ADD COLUMN source ... NOT NULL DEFAULT ... relies on the '
            'fast-default optimization introduced in PostgreSQL 11; on earlier versions the same '
            'statement triggers a full table rewrite under an ACCESS EXCLUSIVE lock for an unknown '
            'duration against unknown table size.',
            current_setting('server_version_num');
        END IF;
      END $$;
    `);

    // Block 2 -- Dependencies: core.users, pgcrypto, core.set_updated_at(), core.employment_type.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_fn_count int;
        v_fn record;
        v_type_oid oid;
        v_labels text[];
      BEGIN
        IF to_regclass('core.users') IS NULL THEN
          RAISE EXCEPTION 'Prerequisite missing: core.users does not exist.';
        END IF;

        IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pgcrypto') THEN
          RAISE EXCEPTION 'Prerequisite missing: pgcrypto extension is not installed (required by core.employees.id DEFAULT gen_random_uuid()).';
        END IF;

        SELECT count(*) INTO v_fn_count
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE p.proname = 'set_updated_at' AND n.nspname = 'core' AND p.pronargs = 0;

        IF v_fn_count = 0 THEN
          RAISE EXCEPTION 'Prerequisite missing: core.set_updated_at() (zero-argument overload) does not exist.';
        ELSIF v_fn_count > 1 THEN
          RAISE EXCEPTION 'Prerequisite ambiguous: % zero-argument functions named core.set_updated_at exist; expected exactly one.', v_fn_count;
        END IF;

        SELECT p.oid, p.prorettype, p.prokind, p.provolatile, p.prosecdef, p.proisstrict
          INTO v_fn
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE p.proname = 'set_updated_at' AND n.nspname = 'core' AND p.pronargs = 0;

        IF v_fn.prorettype <> 'trigger'::regtype
           OR v_fn.prokind <> 'f'
           OR v_fn.provolatile <> 'v'
           OR v_fn.prosecdef <> false
           OR v_fn.proisstrict <> false
        THEN
          RAISE EXCEPTION
            'Prerequisite incompatible: core.set_updated_at() kind/volatility/security does not match '
            'the expected definition (prorettype=%, prokind=%, provolatile=%, prosecdef=%, proisstrict=%).',
            v_fn.prorettype, v_fn.prokind, v_fn.provolatile, v_fn.prosecdef, v_fn.proisstrict;
        END IF;

        SELECT t.oid INTO v_type_oid
          FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
         WHERE t.typname = 'employment_type' AND n.nspname = 'core' AND t.typtype = 'e';

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Prerequisite missing: core.employment_type does not exist.';
        END IF;

        SELECT array_agg(enumlabel ORDER BY enumsortorder) INTO v_labels
          FROM pg_enum WHERE enumtypid = v_type_oid;

        IF v_labels IS DISTINCT FROM ARRAY['full_time','part_time','contractor','intern'] THEN
          RAISE EXCEPTION 'Prerequisite incompatible: core.employment_type labels/order are %, expected [full_time, part_time, contractor, intern].', v_labels;
        END IF;
      END $$;
    `);

    // Block 3 -- core.employment_status.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_type_oid oid;
        v_labels text[];
      BEGIN
        SELECT t.oid INTO v_type_oid
          FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
         WHERE t.typname = 'employment_status' AND n.nspname = 'core' AND t.typtype = 'e';

        IF NOT FOUND THEN
          CREATE TYPE core.employment_status AS ENUM ('active','on_leave','resigned','terminated');
        ELSE
          SELECT array_agg(enumlabel ORDER BY enumsortorder) INTO v_labels
            FROM pg_enum WHERE enumtypid = v_type_oid;

          IF v_labels IS DISTINCT FROM ARRAY['active','on_leave','resigned','terminated'] THEN
            RAISE EXCEPTION 'core.employment_status exists but its labels/order are %, expected [active, on_leave, resigned, terminated].', v_labels;
          END IF;
        END IF;
      END $$;
    `);

    // Block 4 -- core.employees, absent case.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('core.employees') IS NULL THEN
          CREATE TABLE core.employees (
            id uuid DEFAULT gen_random_uuid() NOT NULL,
            user_id uuid NOT NULL,
            employee_code bigint,
            start_date date,
            employment_type core.employment_type,
            employment_status core.employment_status DEFAULT 'active'::core.employment_status NOT NULL,
            end_date date,
            created_at timestamptz DEFAULT now() NOT NULL,
            updated_at timestamptz DEFAULT now() NOT NULL,
            CONSTRAINT employees_pkey PRIMARY KEY (id),
            CONSTRAINT employees_user_id_unique UNIQUE (user_id),
            CONSTRAINT employees_user_id_fkey FOREIGN KEY (user_id) REFERENCES core.users(id) ON DELETE RESTRICT
          );

          CREATE UNIQUE INDEX idx_employees_employee_code
            ON core.employees USING btree (employee_code) WHERE (employee_code IS NOT NULL);

          CREATE TRIGGER trg_employees_set_updated_at
            BEFORE UPDATE ON core.employees
            FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();
        END IF;
      END $$;
    `);

    // Block 5 -- core.employees column-set diff. Must run, and must pass, before Blocks 6-11.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_oid oid := to_regclass('core.employees');
        v_actual text[];
        v_expected text[] := ARRAY['id','user_id','employee_code','start_date','employment_type',
                                    'employment_status','end_date','created_at','updated_at'];
        v_missing text[];
        v_extra text[];
      BEGIN
        IF v_oid IS NULL THEN
          RAISE EXCEPTION 'core.employees does not exist -- Block 4 should have created it; this is an internal ordering error if reached.';
        END IF;

        SELECT array_agg(attname) INTO v_actual
          FROM pg_attribute WHERE attrelid = v_oid AND attnum > 0 AND NOT attisdropped;

        SELECT array_agg(c) INTO v_missing FROM unnest(v_expected) c WHERE c <> ALL(v_actual);
        SELECT array_agg(c) INTO v_extra   FROM unnest(v_actual)   c WHERE c <> ALL(v_expected);

        IF v_missing IS NOT NULL THEN
          RAISE EXCEPTION 'core.employees is missing expected column(s): %. No column will be added automatically.', array_to_string(v_missing, ', ');
        END IF;

        IF v_extra IS NOT NULL THEN
          RAISE EXCEPTION 'core.employees has unexpected additional column(s): %. Refusing to proceed.', array_to_string(v_extra, ', ');
        END IF;
      END $$;
    `);

    // Block 6 -- core.employees per-column property validation. Reached only if Block 5 raised nothing.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_oid oid := to_regclass('core.employees');
        v_col record;
        v_ok boolean;
      BEGIN
        FOR v_col IN
          SELECT a.attname, bn.nspname AS tschema, bt.typname AS tname, a.atttypmod, a.attnotnull,
                 pg_get_expr(ad.adbin, ad.adrelid) AS def
            FROM pg_attribute a
            JOIN pg_type bt ON bt.oid = a.atttypid
            JOIN pg_namespace bn ON bn.oid = bt.typnamespace
            LEFT JOIN pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
           WHERE a.attrelid = v_oid AND a.attnum > 0 AND NOT a.attisdropped
        LOOP
          v_ok := CASE v_col.attname
            WHEN 'id'                THEN v_col.tschema='pg_catalog' AND v_col.tname='uuid'        AND v_col.atttypmod=-1 AND v_col.attnotnull     AND v_col.def = 'gen_random_uuid()'
            WHEN 'user_id'           THEN v_col.tschema='pg_catalog' AND v_col.tname='uuid'        AND v_col.atttypmod=-1 AND v_col.attnotnull     AND v_col.def IS NULL
            WHEN 'employee_code'     THEN v_col.tschema='pg_catalog' AND v_col.tname='int8'        AND v_col.atttypmod=-1 AND NOT v_col.attnotnull AND v_col.def IS NULL
            WHEN 'start_date'        THEN v_col.tschema='pg_catalog' AND v_col.tname='date'        AND v_col.atttypmod=-1 AND NOT v_col.attnotnull AND v_col.def IS NULL
            WHEN 'employment_type'   THEN v_col.tschema='core'       AND v_col.tname='employment_type'   AND v_col.atttypmod=-1 AND NOT v_col.attnotnull AND v_col.def IS NULL
            WHEN 'employment_status' THEN v_col.tschema='core'       AND v_col.tname='employment_status' AND v_col.atttypmod=-1 AND v_col.attnotnull     AND v_col.def = '''active''::core.employment_status'
            WHEN 'end_date'          THEN v_col.tschema='pg_catalog' AND v_col.tname='date'        AND v_col.atttypmod=-1 AND NOT v_col.attnotnull AND v_col.def IS NULL
            WHEN 'created_at'        THEN v_col.tschema='pg_catalog' AND v_col.tname='timestamptz' AND v_col.atttypmod=-1 AND v_col.attnotnull     AND v_col.def = 'now()'
            WHEN 'updated_at'        THEN v_col.tschema='pg_catalog' AND v_col.tname='timestamptz' AND v_col.atttypmod=-1 AND v_col.attnotnull     AND v_col.def = 'now()'
            ELSE false -- unreachable: Block 5 already proved the column set matches exactly
          END;

          IF NOT v_ok THEN
            RAISE EXCEPTION 'core.employees.% does not match the expected definition (type=%.%, typmod=%, notnull=%, default=%).',
              v_col.attname, v_col.tschema, v_col.tname, v_col.atttypmod, v_col.attnotnull, v_col.def;
          END IF;
        END LOOP;
      END $$;
    `);

    // Block 7 -- Primary key.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_oid oid := to_regclass('core.employees');
        v_id_attnum smallint;
        v_pk record;
      BEGIN
        SELECT attnum INTO v_id_attnum FROM pg_attribute WHERE attrelid = v_oid AND attname = 'id';
        IF v_id_attnum IS NULL THEN
          RAISE EXCEPTION 'core.employees.id column not found when resolving its attnum -- internal consistency failure (Block 5 should have already guaranteed this column exists).';
        END IF;

        SELECT c.conkey, c.condeferrable, c.condeferred, i.indisunique, i.indisvalid, i.indisready,
               i.indisprimary, am.amname
          INTO v_pk
          FROM pg_constraint c
          JOIN pg_index i  ON i.indexrelid = c.conindid
          JOIN pg_class ic ON ic.oid = i.indexrelid
          JOIN pg_am am    ON am.oid = ic.relam
         WHERE c.conrelid = v_oid AND c.contype = 'p';

        IF NOT FOUND THEN
          RAISE EXCEPTION 'core.employees has no primary key.';
        END IF;

        IF NOT (
          v_pk.conkey = ARRAY[v_id_attnum]
          AND v_pk.condeferrable = false AND v_pk.condeferred = false
          AND v_pk.indisunique AND v_pk.indisvalid AND v_pk.indisready AND v_pk.indisprimary
          AND v_pk.amname = 'btree'
        ) THEN
          RAISE EXCEPTION 'core.employees primary key does not match the expected definition (conkey=%, deferrable=%, deferred=%, unique=%, valid=%, ready=%, primary=%, am=%).',
            v_pk.conkey, v_pk.condeferrable, v_pk.condeferred, v_pk.indisunique, v_pk.indisvalid, v_pk.indisready, v_pk.indisprimary, v_pk.amname;
        END IF;
      END $$;
    `);

    // Block 8 -- Unique constraint on user_id.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_oid oid := to_regclass('core.employees');
        v_user_id_attnum smallint;
        v_uq_count int;
        v_uq record;
      BEGIN
        SELECT attnum INTO v_user_id_attnum FROM pg_attribute WHERE attrelid = v_oid AND attname = 'user_id';
        IF v_user_id_attnum IS NULL THEN
          RAISE EXCEPTION 'core.employees.user_id column not found when resolving its attnum.';
        END IF;

        SELECT count(*) INTO v_uq_count FROM pg_constraint WHERE conrelid = v_oid AND contype = 'u';

        IF v_uq_count = 0 THEN
          IF EXISTS (
            SELECT 1 FROM pg_index i WHERE i.indrelid = v_oid AND i.indisunique
              AND ARRAY(SELECT unnest(i.indkey::smallint[])) = ARRAY[v_user_id_attnum]
          ) THEN
            RAISE EXCEPTION 'core.employees.user_id has a bare unique index but no named UNIQUE constraint -- this specification requires the constraint form and treats a bare index as incompatible, not equivalent.';
          END IF;
          RAISE EXCEPTION 'core.employees has no unique constraint on user_id.';
        ELSIF v_uq_count > 1 THEN
          RAISE EXCEPTION 'core.employees has % UNIQUE constraints; expected exactly one.', v_uq_count;
        END IF;

        SELECT c.conkey, c.condeferrable, c.condeferred, i.indisunique, i.indisvalid, i.indisready,
               i.indkey, (i.indpred IS NULL) AS not_partial, am.amname
          INTO v_uq
          FROM pg_constraint c
          JOIN pg_index i  ON i.indexrelid = c.conindid
          JOIN pg_class ic ON ic.oid = i.indexrelid
          JOIN pg_am am    ON am.oid = ic.relam
         WHERE c.conrelid = v_oid AND c.contype = 'u';

        IF NOT (
          v_uq.conkey = ARRAY[v_user_id_attnum]
          AND v_uq.condeferrable = false AND v_uq.condeferred = false
          AND v_uq.indisunique AND v_uq.indisvalid AND v_uq.indisready
          AND ARRAY(SELECT unnest(v_uq.indkey::smallint[])) = ARRAY[v_user_id_attnum]
          AND v_uq.not_partial
          AND v_uq.amname = 'btree'
        ) THEN
          RAISE EXCEPTION 'core.employees unique constraint on user_id does not match the expected definition (conkey=%, indkey=%, partial=%, am=%).',
            v_uq.conkey, v_uq.indkey, NOT v_uq.not_partial, v_uq.amname;
        END IF;
      END $$;
    `);

    // Block 9 -- Foreign key.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_oid oid := to_regclass('core.employees');
        v_users_oid oid := to_regclass('core.users');
        v_user_id_attnum smallint;
        v_users_id_attnum smallint;
        v_fk_count int;
        v_fk record;
      BEGIN
        SELECT attnum INTO v_user_id_attnum  FROM pg_attribute WHERE attrelid = v_oid       AND attname = 'user_id';
        SELECT attnum INTO v_users_id_attnum FROM pg_attribute WHERE attrelid = v_users_oid AND attname = 'id';
        IF v_user_id_attnum IS NULL OR v_users_id_attnum IS NULL THEN
          RAISE EXCEPTION 'Could not resolve attnum for core.employees.user_id or core.users.id.';
        END IF;

        SELECT count(*) INTO v_fk_count FROM pg_constraint WHERE conrelid = v_oid AND contype = 'f';

        IF v_fk_count = 0 THEN
          RAISE EXCEPTION 'core.employees has no foreign key at all.';
        ELSIF v_fk_count > 1 THEN
          RAISE EXCEPTION 'core.employees has % foreign keys; expected exactly one.', v_fk_count;
        END IF;

        SELECT c.conkey, c.confkey, c.confrelid, c.confdeltype, c.confupdtype, c.confmatchtype,
               c.condeferrable, c.condeferred, c.convalidated
          INTO v_fk
          FROM pg_constraint c
         WHERE c.conrelid = v_oid AND c.contype = 'f';

        IF v_fk.conkey <> ARRAY[v_user_id_attnum] THEN
          RAISE EXCEPTION 'core.employees'' single foreign key does not cover exactly user_id (conkey=%) -- a composite or differently-targeted FK is present.', v_fk.conkey;
        END IF;

        IF NOT (
          v_fk.confrelid = v_users_oid
          AND v_fk.confkey = ARRAY[v_users_id_attnum]
          AND v_fk.confdeltype = 'r'
          AND v_fk.confupdtype = 'a'
          AND v_fk.confmatchtype = 's'
          AND v_fk.condeferrable = false AND v_fk.condeferred = false
          AND v_fk.convalidated
        ) THEN
          RAISE EXCEPTION 'core.employees foreign key on user_id does not match the expected definition (ref=%, confkey=%, ondelete=%, onupdate=%, match=%, validated=%).',
            v_fk.confrelid::regclass, v_fk.confkey, v_fk.confdeltype, v_fk.confupdtype, v_fk.confmatchtype, v_fk.convalidated;
        END IF;
      END $$;
    `);

    // Block 10 -- Partial unique index on employee_code.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_oid oid := to_regclass('core.employees');
        v_idx_oid oid := to_regclass('core.idx_employees_employee_code');
        v_code_attnum smallint;
        v_idx record;
        v_opclass_name name;
      BEGIN
        SELECT attnum INTO v_code_attnum FROM pg_attribute WHERE attrelid = v_oid AND attname = 'employee_code';
        IF v_code_attnum IS NULL THEN
          RAISE EXCEPTION 'core.employees.employee_code column not found when resolving its attnum.';
        END IF;

        IF v_idx_oid IS NULL THEN
          IF EXISTS (
            SELECT 1 FROM core.employees GROUP BY employee_code HAVING count(*) > 1 AND employee_code IS NOT NULL
          ) THEN
            RAISE EXCEPTION 'Cannot create idx_employees_employee_code: existing rows already contain duplicate non-NULL employee_code values.';
          END IF;

          CREATE UNIQUE INDEX idx_employees_employee_code
            ON core.employees USING btree (employee_code) WHERE (employee_code IS NOT NULL);
        ELSE
          SELECT i.indrelid, i.indnatts, i.indnkeyatts, i.indkey, i.indisunique, i.indisvalid, i.indisready,
                 (i.indexprs IS NULL) AS no_expr_keys, pg_get_expr(i.indpred, i.indrelid) AS predicate,
                 am.amname, i.indcollation[0] AS coll0, i.indclass[0] AS opclass0
            INTO v_idx
            FROM pg_index i JOIN pg_class ic ON ic.oid = i.indexrelid JOIN pg_am am ON am.oid = ic.relam
           WHERE i.indexrelid = v_idx_oid;

          SELECT opcname INTO v_opclass_name FROM pg_opclass WHERE oid = v_idx.opclass0;

          IF NOT (
            v_idx.indrelid = v_oid
            AND v_idx.indnatts = 1 AND v_idx.indnkeyatts = 1
            AND ARRAY(SELECT unnest(v_idx.indkey::smallint[])) = ARRAY[v_code_attnum]
            AND v_idx.indisunique AND v_idx.indisvalid AND v_idx.indisready
            AND v_idx.no_expr_keys
            AND v_idx.predicate = '(employee_code IS NOT NULL)'
            AND v_idx.amname = 'btree'
            AND v_idx.coll0 = 0
            AND v_opclass_name = 'int8_ops'
          ) THEN
            RAISE EXCEPTION 'idx_employees_employee_code exists but does not match the expected definition (table=%, natts=%, nkeyatts=%, key=%, unique=%, valid=%, ready=%, noexpr=%, predicate=%, am=%, opclass=%).',
              v_idx.indrelid::regclass, v_idx.indnatts, v_idx.indnkeyatts, v_idx.indkey, v_idx.indisunique, v_idx.indisvalid, v_idx.indisready, v_idx.no_expr_keys, v_idx.predicate, v_idx.amname, v_opclass_name;
          END IF;
        END IF;
      END $$;
    `);

    // Block 11 -- Trigger.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_oid oid := to_regclass('core.employees');
        v_fn_count int;
        v_fn_oid oid;
        v_trg record;
      BEGIN
        SELECT count(*) INTO v_fn_count
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE p.proname = 'set_updated_at' AND n.nspname = 'core' AND p.pronargs = 0;

        IF v_fn_count <> 1 THEN
          RAISE EXCEPTION 'Expected exactly one zero-argument core.set_updated_at(); found %.', v_fn_count;
        END IF;

        SELECT p.oid INTO v_fn_oid
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE p.proname = 'set_updated_at' AND n.nspname = 'core' AND p.pronargs = 0;

        SELECT t.tgtype, t.tgenabled, t.tgfoid, t.tgqual, t.tgnargs, t.tgargs
          INTO v_trg
          FROM pg_trigger t
         WHERE t.tgrelid = v_oid AND t.tgname = 'trg_employees_set_updated_at' AND NOT t.tgisinternal;

        IF NOT FOUND THEN
          CREATE TRIGGER trg_employees_set_updated_at
            BEFORE UPDATE ON core.employees
            FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();
        ELSE
          IF NOT (
            v_trg.tgtype = 19
            AND v_trg.tgenabled = 'O'
            AND v_trg.tgfoid = v_fn_oid
            AND v_trg.tgqual IS NULL
            AND v_trg.tgnargs = 0
            AND v_trg.tgargs = ''::bytea
          ) THEN
            RAISE EXCEPTION 'trg_employees_set_updated_at exists but does not match the expected definition (tgtype=%, tgenabled=%, tgfoid=% [expected %], hasqual=%, tgnargs=%).',
              v_trg.tgtype, v_trg.tgenabled, v_trg.tgfoid, v_fn_oid, (v_trg.tgqual IS NOT NULL), v_trg.tgnargs;
          END IF;
        END IF;
      END $$;
    `);

    // Block 12 -- hr.device_scans existence (owned by 1788513000000-DeviceScansFingerprintModule.ts).
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('hr.device_scans') IS NULL THEN
          RAISE EXCEPTION 'hr.device_scans does not exist. This migration does not create it (owned by 1788513000000-DeviceScansFingerprintModule.ts).';
        END IF;
      END $$;
    `);

    // Block 13 -- hr.device_scans.source column.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_col record;
      BEGIN
        SELECT data_type, character_maximum_length, is_nullable, column_default
          INTO v_col
          FROM information_schema.columns
         WHERE table_schema = 'hr' AND table_name = 'device_scans' AND column_name = 'source';

        IF NOT FOUND THEN
          IF current_setting('server_version_num')::int < 110000 THEN
            RAISE EXCEPTION 'Cannot safely add hr.device_scans.source: server_version_num=% is below PostgreSQL 11 (see Block 1).', current_setting('server_version_num');
          END IF;

          ALTER TABLE hr.device_scans
            ADD COLUMN source character varying(20) DEFAULT 'fingerprint'::character varying NOT NULL;
        ELSE
          IF NOT (
            v_col.data_type = 'character varying'
            AND v_col.character_maximum_length = 20
            AND v_col.is_nullable = 'NO'
            AND v_col.column_default = '''fingerprint''::character varying'
          ) THEN
            RAISE EXCEPTION 'hr.device_scans.source exists but does not match the expected definition (type=%, length=%, nullable=%, default=%).',
              v_col.data_type, v_col.character_maximum_length, v_col.is_nullable, v_col.column_default;
          END IF;
        END IF;
      END $$;
    `);

    // Block 14 -- chk_device_scans_source CHECK constraint.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_scans_oid oid := to_regclass('hr.device_scans');
        v_con record;
        v_reference_expr text;
        v_bad_rows bigint;
      BEGIN
        SELECT c.contype, c.convalidated, c.conislocal, c.coninhcount, c.conrelid,
               pg_get_expr(c.conbin, c.conrelid) AS expr
          INTO v_con
          FROM pg_constraint c
         WHERE c.conname = 'chk_device_scans_source' AND c.conrelid = v_scans_oid;

        IF NOT FOUND THEN
          SELECT count(*) INTO v_bad_rows
            FROM hr.device_scans WHERE source IS NULL OR source NOT IN ('fingerprint','app');

          IF v_bad_rows > 0 THEN
            RAISE EXCEPTION '% existing hr.device_scans row(s) have a NULL or unexpected source value; cannot add chk_device_scans_source.', v_bad_rows;
          END IF;

          ALTER TABLE hr.device_scans
            ADD CONSTRAINT chk_device_scans_source
            CHECK ((source)::text = ANY ((ARRAY['fingerprint','app']::character varying[])::text[]));
        ELSE
          IF NOT (v_con.contype = 'c' AND v_con.convalidated AND v_con.conislocal AND v_con.coninhcount = 0) THEN
            RAISE EXCEPTION 'chk_device_scans_source fails a direct catalog check (contype=%, validated=%, local=%, inhcount=%).',
              v_con.contype, v_con.convalidated, v_con.conislocal, v_con.coninhcount;
          END IF;

          CREATE TEMP TABLE _reconciliation_probe_source (source character varying(20)) ON COMMIT DROP;
          ALTER TABLE _reconciliation_probe_source
            ADD CONSTRAINT _reconciliation_probe_source_chk
            CHECK ((source)::text = ANY ((ARRAY['fingerprint','app']::character varying[])::text[]));

          SELECT pg_get_expr(conbin, conrelid) INTO v_reference_expr
            FROM pg_constraint WHERE conname = '_reconciliation_probe_source_chk'
              AND conrelid = 'pg_temp._reconciliation_probe_source'::regclass;

          IF v_con.expr IS DISTINCT FROM v_reference_expr THEN
            RAISE EXCEPTION 'chk_device_scans_source does not match this server''s own canonical form of the expected definition. Expected: %; found: %.', v_reference_expr, v_con.expr;
          END IF;

          DROP TABLE _reconciliation_probe_source;
        END IF;
      END $$;
    `);
  }

  // Intentionally irreversible (PHASE_2_FINAL_SQL_SPECIFICATION.md §9): a rollback
  // cannot distinguish data this migration itself created from data that already
  // existed before it ran (e.g. a core.employees row, or a hr.device_scans row
  // with source = 'app', that predates this migration) -- dropping those objects
  // on revert risks destroying real employee or attendance-source data this
  // migration never touched. No SQL of any kind is executed here.
  public async down(): Promise<void> {
    throw new Error(
      'This migration is intentionally irreversible. It formalizes core.employees, ' +
      'core.employment_status, and hr.device_scans.source in tracked migration history ' +
      'without altering or deleting any pre-existing data or schema object it found ' +
      'already in place. A rollback cannot distinguish data this migration itself created ' +
      'from data that already existed before it ran -- dropping those objects on revert ' +
      'risks destroying real employee or attendance-source data this migration never ' +
      'touched. If this migration must be undone, restore the database from a backup ' +
      'taken before it ran.',
    );
  }
}
