// Part B of "One user column per person link" (claude_prompt.txt /
// PROGRESS_LOG.md v30) -- renames team_member_id -> user_id on the six
// tables that still used the old hr.team_members-era naming, renames the
// core.team_member_access_scope enum to core.user_access_scope, and
// renames every index/constraint whose name contains "team_member" on
// those six tables so it says "user" instead. Does NOT touch
// hr.team_members (the Stage 5 read-only view) -- confirmed below that
// its definition names no renamed column, and the task says to leave it
// alone regardless.
//
// Live-DB facts gathered before writing this file (full detail in
// PROGRESS_LOG.md v30):
//   - None of hr.device_scans, hr.device_user_map, hr.work_assignments,
//     hr.work_progress_updates, hr.work_sessions, operations.job_part_usages
//     has a user_id column today -- confirmed in the catalog, re-checked
//     by this migration's own pre-flight check below.
//   - operations.recompute_work_order_status(uuid) (not a trigger itself;
//     called from a trigger on hr.work_sessions) reads
//     hr.work_assignments.team_member_id and hr.work_sessions.team_member_id
//     -- rewritten below to user_id, same behaviour otherwise.
//   - idx_work_sessions_one_open_per_employee is deliberately left exactly
//     as named -- it does not contain the substring "team_member" (only
//     "employee"), so it is out of this task's literal rename scope;
//     this migration only renames names containing "team_member".
//   - hr.team_members' view definition (Stage 5) selects
//     access_scope/is_technician/etc. directly off core.users by their own
//     names -- it names no team_member_id/team_member_access_scope
//     identifier anywhere, so renaming the enum (a pure OID-preserving
//     rename, like Stage 4's enum schema moves) and the six columns has
//     no effect on it. Re-confirmed live by this migration's own
//     pre-flight check.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class OneUserColumnPerLinkPartBRenameTeamMember1788520000000 implements MigrationInterface {
  name = 'OneUserColumnPerLinkPartBRenameTeamMember1788520000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Pre-flight: none of the six tables may already have a user_id
    // column, and hr.team_members' view definition must not mention
    // team_member_id or the enum type name.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_count int;
        v_bad text;
      BEGIN
        SELECT count(*), string_agg(table_schema || '.' || table_name, ', ')
          INTO v_count, v_bad
          FROM information_schema.columns
          WHERE column_name = 'user_id'
            AND (table_schema, table_name) IN (
              ('hr','device_scans'), ('hr','device_user_map'), ('hr','work_assignments'),
              ('hr','work_progress_updates'), ('hr','work_sessions'), ('operations','job_part_usages')
            );
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Part B abort: % table(s) already have a user_id column: %', v_count, v_bad;
        END IF;

        SELECT count(*) INTO v_count
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'hr' AND c.relname = 'team_members' AND c.relkind = 'v'
            AND pg_get_viewdef(c.oid) ~* '(team_member_id|team_member_access_scope)';
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Part B abort: hr.team_members'' view definition mentions a renamed identifier -- investigate before renaming.';
        END IF;
      END $$;
    `);

    // 2. Rename the columns.
    await queryRunner.query(`
      ALTER TABLE hr.device_scans RENAME COLUMN team_member_id TO user_id;
      ALTER TABLE hr.device_user_map RENAME COLUMN team_member_id TO user_id;
      ALTER TABLE hr.work_assignments RENAME COLUMN team_member_id TO user_id;
      ALTER TABLE hr.work_progress_updates RENAME COLUMN team_member_id TO user_id;
      ALTER TABLE hr.work_sessions RENAME COLUMN team_member_id TO user_id;
      ALTER TABLE operations.job_part_usages RENAME COLUMN team_member_id TO user_id;
    `);

    // 3. Rename the enum (OID-preserving, like Stage 4's ALTER TYPE ...
    // SET SCHEMA -- core.users.access_scope and hr.team_members'
    // view-level access_scope expression keep working unchanged).
    await queryRunner.query(`
      ALTER TYPE core.team_member_access_scope RENAME TO user_access_scope;
    `);

    // 4. Rename every index/constraint whose name contains "team_member".
    await queryRunner.query(`
      ALTER INDEX hr.idx_device_scans_team_member RENAME TO idx_device_scans_user;
      ALTER TABLE hr.device_scans RENAME CONSTRAINT device_scans_team_member_id_fkey TO device_scans_user_id_fkey;

      ALTER TABLE hr.device_user_map RENAME CONSTRAINT device_user_map_team_member_id_fkey TO device_user_map_user_id_fkey;

      ALTER INDEX hr.idx_work_assignments_team_member RENAME TO idx_work_assignments_user;
      ALTER INDEX hr.uq_work_assignments_team_member_work_order RENAME TO uq_work_assignments_user_work_order;
      ALTER TABLE hr.work_assignments RENAME CONSTRAINT work_assignments_team_member_id_fkey TO work_assignments_user_id_fkey;
      ALTER TABLE hr.work_assignments RENAME CONSTRAINT work_assignments_team_member_id_not_null TO work_assignments_user_id_not_null;

      ALTER INDEX hr.idx_work_progress_team_member RENAME TO idx_work_progress_user;
      ALTER TABLE hr.work_progress_updates RENAME CONSTRAINT work_progress_updates_team_member_id_fkey TO work_progress_updates_user_id_fkey;
      ALTER TABLE hr.work_progress_updates RENAME CONSTRAINT work_progress_updates_team_member_id_not_null TO work_progress_updates_user_id_not_null;

      ALTER INDEX hr.idx_work_sessions_team_member RENAME TO idx_work_sessions_user;
      ALTER TABLE hr.work_sessions RENAME CONSTRAINT work_sessions_team_member_id_fkey TO work_sessions_user_id_fkey;
      ALTER TABLE hr.work_sessions RENAME CONSTRAINT work_sessions_team_member_id_not_null TO work_sessions_user_id_not_null;

      ALTER INDEX operations.idx_job_part_usages_team_member_id RENAME TO idx_job_part_usages_user_id;
      ALTER TABLE operations.job_part_usages RENAME CONSTRAINT job_part_usages_team_member_id_fkey TO job_part_usages_user_id_fkey;
      ALTER TABLE operations.job_part_usages RENAME CONSTRAINT job_part_usages_team_member_id_not_null TO job_part_usages_user_id_not_null;
    `);

    // 5. Rewrite the one function that reads the renamed columns by name.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION operations.recompute_work_order_status(p_work_order_id uuid)
       RETURNS void
       LANGUAGE plpgsql
      AS $function$
            DECLARE
              v_incomplete_count int;
            BEGIN
              IF NOT EXISTS (SELECT 1 FROM hr.work_assignments WHERE work_order_id = p_work_order_id) THEN
                RETURN;
              END IF;

              SELECT COUNT(*) INTO v_incomplete_count
              FROM hr.work_assignments wa
              WHERE wa.work_order_id = p_work_order_id
                AND NOT EXISTS (
                  SELECT 1
                  FROM hr.work_sessions ws
                  WHERE ws.user_id = wa.user_id
                    AND ws.work_order_id = p_work_order_id
                    AND ws.check_out_at IS NOT NULL
                    AND ws.job_status_at_checkout = 'completed'
                    AND ws.check_in_at = (
                      SELECT MAX(ws2.check_in_at)
                      FROM hr.work_sessions ws2
                      WHERE ws2.user_id = wa.user_id
                        AND ws2.work_order_id = p_work_order_id
                    )
                );

              IF v_incomplete_count = 0 THEN
                UPDATE operations.work_orders
                SET status = 'completed'
                WHERE id = p_work_order_id AND status <> 'completed';
              END IF;
            END; $function$;
    `);

    // 6. Post-checks.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_count int;
        v_bad text;
      BEGIN
        SELECT count(*), string_agg(table_schema || '.' || table_name, ', ')
          INTO v_count, v_bad
          FROM information_schema.columns
          WHERE column_name = 'team_member_id'
            AND (table_schema, table_name) IN (
              ('hr','device_scans'), ('hr','device_user_map'), ('hr','work_assignments'),
              ('hr','work_progress_updates'), ('hr','work_sessions'), ('operations','job_part_usages')
            );
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Part B post-check failed: % table(s) still have team_member_id: %', v_count, v_bad;
        END IF;

        SELECT count(*) INTO v_count FROM pg_type WHERE typname = 'team_member_access_scope';
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Part B post-check failed: core.team_member_access_scope still exists';
        END IF;

        SELECT count(*), string_agg(relname, ', ') INTO v_count, v_bad
          FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname IN ('hr','operations') AND c.relname ILIKE '%team_member%'
            AND NOT (n.nspname = 'hr' AND c.relname = 'team_members');
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Part B post-check failed: % object(s) still named with team_member: %', v_count, v_bad;
        END IF;

        SELECT count(*), string_agg(conname, ', ') INTO v_count, v_bad
          FROM pg_constraint WHERE conname ILIKE '%team_member%';
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Part B post-check failed: % constraint(s) still named with team_member: %', v_count, v_bad;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION operations.recompute_work_order_status(p_work_order_id uuid)
       RETURNS void
       LANGUAGE plpgsql
      AS $function$
            DECLARE
              v_incomplete_count int;
            BEGIN
              IF NOT EXISTS (SELECT 1 FROM hr.work_assignments WHERE work_order_id = p_work_order_id) THEN
                RETURN;
              END IF;

              SELECT COUNT(*) INTO v_incomplete_count
              FROM hr.work_assignments wa
              WHERE wa.work_order_id = p_work_order_id
                AND NOT EXISTS (
                  SELECT 1
                  FROM hr.work_sessions ws
                  WHERE ws.team_member_id = wa.team_member_id
                    AND ws.work_order_id = p_work_order_id
                    AND ws.check_out_at IS NOT NULL
                    AND ws.job_status_at_checkout = 'completed'
                    AND ws.check_in_at = (
                      SELECT MAX(ws2.check_in_at)
                      FROM hr.work_sessions ws2
                      WHERE ws2.team_member_id = wa.team_member_id
                        AND ws2.work_order_id = p_work_order_id
                    )
                );

              IF v_incomplete_count = 0 THEN
                UPDATE operations.work_orders
                SET status = 'completed'
                WHERE id = p_work_order_id AND status <> 'completed';
              END IF;
            END; $function$;
    `);

    await queryRunner.query(`
      ALTER INDEX hr.idx_device_scans_user RENAME TO idx_device_scans_team_member;
      ALTER TABLE hr.device_scans RENAME CONSTRAINT device_scans_user_id_fkey TO device_scans_team_member_id_fkey;

      ALTER TABLE hr.device_user_map RENAME CONSTRAINT device_user_map_user_id_fkey TO device_user_map_team_member_id_fkey;

      ALTER INDEX hr.idx_work_assignments_user RENAME TO idx_work_assignments_team_member;
      ALTER INDEX hr.uq_work_assignments_user_work_order RENAME TO uq_work_assignments_team_member_work_order;
      ALTER TABLE hr.work_assignments RENAME CONSTRAINT work_assignments_user_id_fkey TO work_assignments_team_member_id_fkey;
      ALTER TABLE hr.work_assignments RENAME CONSTRAINT work_assignments_user_id_not_null TO work_assignments_team_member_id_not_null;

      ALTER INDEX hr.idx_work_progress_user RENAME TO idx_work_progress_team_member;
      ALTER TABLE hr.work_progress_updates RENAME CONSTRAINT work_progress_updates_user_id_fkey TO work_progress_updates_team_member_id_fkey;
      ALTER TABLE hr.work_progress_updates RENAME CONSTRAINT work_progress_updates_user_id_not_null TO work_progress_updates_team_member_id_not_null;

      ALTER INDEX hr.idx_work_sessions_user RENAME TO idx_work_sessions_team_member;
      ALTER TABLE hr.work_sessions RENAME CONSTRAINT work_sessions_user_id_fkey TO work_sessions_team_member_id_fkey;
      ALTER TABLE hr.work_sessions RENAME CONSTRAINT work_sessions_user_id_not_null TO work_sessions_team_member_id_not_null;

      ALTER INDEX operations.idx_job_part_usages_user_id RENAME TO idx_job_part_usages_team_member_id;
      ALTER TABLE operations.job_part_usages RENAME CONSTRAINT job_part_usages_user_id_fkey TO job_part_usages_team_member_id_fkey;
      ALTER TABLE operations.job_part_usages RENAME CONSTRAINT job_part_usages_user_id_not_null TO job_part_usages_team_member_id_not_null;
    `);

    await queryRunner.query(`
      ALTER TYPE core.user_access_scope RENAME TO team_member_access_scope;
    `);

    await queryRunner.query(`
      ALTER TABLE hr.device_scans RENAME COLUMN user_id TO team_member_id;
      ALTER TABLE hr.device_user_map RENAME COLUMN user_id TO team_member_id;
      ALTER TABLE hr.work_assignments RENAME COLUMN user_id TO team_member_id;
      ALTER TABLE hr.work_progress_updates RENAME COLUMN user_id TO team_member_id;
      ALTER TABLE hr.work_sessions RENAME COLUMN user_id TO team_member_id;
      ALTER TABLE operations.job_part_usages RENAME COLUMN user_id TO team_member_id;
    `);
  }
}
