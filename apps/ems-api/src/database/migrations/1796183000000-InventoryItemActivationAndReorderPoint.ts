import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("v231-R1 -- Migration Rollback Safety and Backend
// Regression Failure Investigation"), Objective 1: v231's own first
// version of this migration had an unconditional `down()` that dropped
// both `is_active`/`reorder_point` outright, even though both columns
// were found to already exist (nullable) in the real reference schema --
// so a real rollback on a database where these columns pre-dated this
// migration would have destroyed pre-existing data, not just "the two
// columns this migration added." v231's own report flagged this as a
// known, unresolved risk rather than silently shipping it; this revision
// fixes it for real.
//
// The core problem `down()` must solve: by the time `down()` runs (a
// separate invocation, potentially long after `up()`), there is no
// in-memory record of what `up()` found when it ran -- "the column
// already existed, nullable, with default X" vs. "the column did not
// exist at all." That fact has to be persisted somewhere during `up()`
// for `down()` to read back later. This migration persists it in a
// small bookkeeping table scoped to this migration
// (`inventory._migration_column_state_1796183000000`), one row per
// column, recording whether `up()` created it (`created_by_migration`)
// and, when it didn't, the column's exact original nullability and
// default expression. `down()` reads this table to decide, per column,
// independently, whether to drop it (created by this migration) or only
// restore its original nullability/default (pre-existing) -- never
// touching a column's existing row *data* either way; dropped only when
// this migration itself is the one that brought the column into
// existence. The table is deleted down to empty, row by row, as each
// column is processed, and dropped entirely once empty -- it is pure
// bookkeeping for this migration's own up/down round trip, not a
// permanent schema addition.
//
// `up()` capture of original state is itself idempotent -- guarded by
// "is there already a tracked row for this column" -- so that running
// `up()` twice in a row without an intervening `down()` (not a scenario
// this task's four required states include, but one `up()` must not
// corrupt) never overwrites a genuine "pre-existing" record with the
// migration's own since-applied NOT NULL/default, which would otherwise
// make `down()` wrongly believe the column's original state already had
// those.
export class InventoryItemActivationAndReorderPoint1796183000000 implements MigrationInterface {
  name = 'InventoryItemActivationAndReorderPoint1796183000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE
        v_already_tracked boolean;
        v_exists boolean;
        v_nullable text;
        v_default text;
      BEGIN
        CREATE TABLE IF NOT EXISTS inventory._migration_column_state_1796183000000 (
          column_name text PRIMARY KEY,
          created_by_migration boolean NOT NULL,
          original_nullable boolean,
          original_default text
        );

        -- is_active ------------------------------------------------------
        SELECT EXISTS (
          SELECT 1 FROM inventory._migration_column_state_1796183000000 WHERE column_name = 'is_active'
        ) INTO v_already_tracked;

        IF NOT v_already_tracked THEN
          SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'inventory' AND table_name = 'items' AND column_name = 'is_active'
          ) INTO v_exists;

          IF NOT v_exists THEN
            INSERT INTO inventory._migration_column_state_1796183000000
              (column_name, created_by_migration, original_nullable, original_default)
            VALUES ('is_active', true, NULL, NULL);
          ELSE
            SELECT is_nullable, column_default INTO v_nullable, v_default
            FROM information_schema.columns
            WHERE table_schema = 'inventory' AND table_name = 'items' AND column_name = 'is_active';

            INSERT INTO inventory._migration_column_state_1796183000000
              (column_name, created_by_migration, original_nullable, original_default)
            VALUES ('is_active', false, (v_nullable = 'YES'), v_default);
          END IF;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'inventory' AND table_name = 'items' AND column_name = 'is_active'
        ) THEN
          ALTER TABLE inventory.items ADD COLUMN is_active boolean;
        END IF;

        -- Only NULL rows are touched -- a pre-existing is_active = false
        -- is never overwritten to true.
        UPDATE inventory.items SET is_active = true WHERE is_active IS NULL;
        ALTER TABLE inventory.items ALTER COLUMN is_active SET DEFAULT true;
        ALTER TABLE inventory.items ALTER COLUMN is_active SET NOT NULL;

        -- reorder_point ---------------------------------------------------
        SELECT EXISTS (
          SELECT 1 FROM inventory._migration_column_state_1796183000000 WHERE column_name = 'reorder_point'
        ) INTO v_already_tracked;

        IF NOT v_already_tracked THEN
          SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'inventory' AND table_name = 'items' AND column_name = 'reorder_point'
          ) INTO v_exists;

          IF NOT v_exists THEN
            INSERT INTO inventory._migration_column_state_1796183000000
              (column_name, created_by_migration, original_nullable, original_default)
            VALUES ('reorder_point', true, NULL, NULL);
          ELSE
            SELECT is_nullable, column_default INTO v_nullable, v_default
            FROM information_schema.columns
            WHERE table_schema = 'inventory' AND table_name = 'items' AND column_name = 'reorder_point';

            INSERT INTO inventory._migration_column_state_1796183000000
              (column_name, created_by_migration, original_nullable, original_default)
            VALUES ('reorder_point', false, (v_nullable = 'YES'), v_default);
          END IF;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'inventory' AND table_name = 'items' AND column_name = 'reorder_point'
        ) THEN
          ALTER TABLE inventory.items ADD COLUMN reorder_point numeric(12,3);
        END IF;

        -- Only NULL rows are touched -- a pre-existing reorder_point =
        -- 12.500 is never overwritten to 5.
        UPDATE inventory.items SET reorder_point = 5 WHERE reorder_point IS NULL;
        ALTER TABLE inventory.items ALTER COLUMN reorder_point SET DEFAULT 5;
        ALTER TABLE inventory.items ALTER COLUMN reorder_point SET NOT NULL;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE
        v_created boolean;
        v_nullable boolean;
        v_default text;
      BEGIN
        IF to_regclass('inventory._migration_column_state_1796183000000') IS NULL THEN
          -- up() never ran against this database (or a prior down() already
          -- fully reverted it) -- nothing recorded, so nothing is touched.
          RETURN;
        END IF;

        -- is_active ------------------------------------------------------
        SELECT created_by_migration, original_nullable, original_default
        INTO v_created, v_nullable, v_default
        FROM inventory._migration_column_state_1796183000000 WHERE column_name = 'is_active';

        IF FOUND THEN
          IF v_created THEN
            ALTER TABLE inventory.items DROP COLUMN IF EXISTS is_active;
          ELSE
            IF v_nullable THEN
              ALTER TABLE inventory.items ALTER COLUMN is_active DROP NOT NULL;
            END IF;
            IF v_default IS NULL THEN
              ALTER TABLE inventory.items ALTER COLUMN is_active DROP DEFAULT;
            ELSE
              EXECUTE format('ALTER TABLE inventory.items ALTER COLUMN is_active SET DEFAULT %s', v_default);
            END IF;
          END IF;
          DELETE FROM inventory._migration_column_state_1796183000000 WHERE column_name = 'is_active';
        END IF;

        -- reorder_point ---------------------------------------------------
        SELECT created_by_migration, original_nullable, original_default
        INTO v_created, v_nullable, v_default
        FROM inventory._migration_column_state_1796183000000 WHERE column_name = 'reorder_point';

        IF FOUND THEN
          IF v_created THEN
            ALTER TABLE inventory.items DROP COLUMN IF EXISTS reorder_point;
          ELSE
            IF v_nullable THEN
              ALTER TABLE inventory.items ALTER COLUMN reorder_point DROP NOT NULL;
            END IF;
            IF v_default IS NULL THEN
              ALTER TABLE inventory.items ALTER COLUMN reorder_point DROP DEFAULT;
            ELSE
              EXECUTE format('ALTER TABLE inventory.items ALTER COLUMN reorder_point SET DEFAULT %s', v_default);
            END IF;
          END IF;
          DELETE FROM inventory._migration_column_state_1796183000000 WHERE column_name = 'reorder_point';
        END IF;

        IF NOT EXISTS (SELECT 1 FROM inventory._migration_column_state_1796183000000) THEN
          DROP TABLE inventory._migration_column_state_1796183000000;
        END IF;
      END $$;
    `);
  }
}
