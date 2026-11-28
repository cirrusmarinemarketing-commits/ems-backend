// "Employee code is the fingerprint-device user code: link scans to
// core.users.employee_code and retire hr.device_user_map"
// (claude_prompt.txt / PROGRESS_LOG.md v36). hr.device_user_map
// (device_user_code -> user_id) is redundant now that the same fact lives
// on core.users.employee_code (idx_users_employee_code, unique partial
// index, added by the Employee CRUD closure task) -- a scan belongs to
// the user whose employee_code equals the scan's device_user_code,
// decision already taken. One transaction: abort-checks, copy codes onto
// core.users, link existing unlinked scans, drop the table. Not
// reversible by a migration (see down()).
import { MigrationInterface, QueryRunner } from 'typeorm';

export class LinkScansByEmployeeCodeRetireDeviceUserMap1788523000000 implements MigrationInterface {
  name = 'LinkScansByEmployeeCodeRetireDeviceUserMap1788523000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1a. Abort-raising checks. Checks #1/#2 are redundant with
    // idx_device_user_map_code (UNIQUE on device_user_code alone, so one
    // code physically cannot belong to two users, and -- separately --
    // one user cannot hold two rows unless two DIFFERENT codes both point
    // at them, which check #1 below still genuinely catches) -- kept
    // anyway for literal fidelity to the task's own four named checks and
    // because a future change to that index should not silently make this
    // migration trust an assumption it no longer verifies.
    await queryRunner.query(`
      DO $$
      DECLARE
        v_count int;
        v_detail text;
      BEGIN
        -- #1: no user given two different codes by the map.
        SELECT count(*), string_agg(user_id::text || ' -> codes {' || codes || '}', '; ')
          INTO v_count, v_detail
        FROM (
          SELECT user_id, string_agg(device_user_code::text, ', ') AS codes
          FROM hr.device_user_map
          WHERE user_id IS NOT NULL
          GROUP BY user_id
          HAVING count(DISTINCT device_user_code) > 1
        ) dup;
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Abort: % user(s) are given more than one device user code by hr.device_user_map: %', v_count, v_detail;
        END IF;

        -- #2: no code in the map belongs to two users.
        SELECT count(*), string_agg(device_user_code::text || ' -> users {' || users || '}', '; ')
          INTO v_count, v_detail
        FROM (
          SELECT device_user_code, string_agg(user_id::text, ', ') AS users
          FROM hr.device_user_map
          WHERE user_id IS NOT NULL
          GROUP BY device_user_code
          HAVING count(DISTINCT user_id) > 1
        ) dup;
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Abort: % device user code(s) belong to more than one user in hr.device_user_map: %', v_count, v_detail;
        END IF;

        -- #3: no core.users.employee_code already differs from the code
        -- the map gives that same user.
        SELECT count(*), string_agg(u.id::text || ' (employee_code=' || u.employee_code::text || ' vs map ' || m.device_user_code::text || ')', '; ')
          INTO v_count, v_detail
        FROM hr.device_user_map m
        JOIN core.users u ON u.id = m.user_id
        WHERE m.user_id IS NOT NULL
          AND u.employee_code IS NOT NULL
          AND u.employee_code <> m.device_user_code;
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Abort: % user(s) already have a core.users.employee_code that differs from what hr.device_user_map would assign them: %', v_count, v_detail;
        END IF;

        -- #4: no map code equals an employee_code already held by a
        -- DIFFERENT user than the one the map assigns it to.
        SELECT count(*), string_agg('map user ' || m.user_id::text || ' code ' || m.device_user_code::text || ' already held by ' || other.id::text, '; ')
          INTO v_count, v_detail
        FROM hr.device_user_map m
        JOIN core.users other ON other.employee_code = m.device_user_code AND other.id <> m.user_id
        WHERE m.user_id IS NOT NULL;
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Abort: % hr.device_user_map code(s) already belong (as employee_code) to a different user than the map assigns: %', v_count, v_detail;
        END IF;
      END $$;
    `);

    // 1b. Copy: every map row with a non-NULL user_id backfills that
    // user's employee_code, only where it is currently NULL (checks #3/#4
    // above already guarantee no conflicting non-NULL value exists).
    await queryRunner.query(`
      UPDATE core.users u
      SET employee_code = m.device_user_code
      FROM hr.device_user_map m
      WHERE m.user_id = u.id
        AND m.user_id IS NOT NULL
        AND u.employee_code IS NULL;
    `);

    // 1c. Link existing scans whose device user code now matches a real
    // employee_code. hr.device_scans has NO append-only trigger (confirmed
    // live via pg_trigger and in its own creation migration's comment --
    // unlike hr.clock_attendance/hr.working_schedules, this table's rows
    // are legitimately recomputed in place by the module's own rule
    // engine) -- so there is nothing to disable/re-enable here. The
    // conditional "disable USER triggers only if one blocks it" from the
    // task's own wording simply does not apply today; stated here rather
    // than silently omitted.
    await queryRunner.query(`
      UPDATE hr.device_scans s
      SET user_id = u.id
      FROM core.users u
      WHERE s.user_id IS NULL
        AND u.employee_code = s.device_user_code;
    `);

    // 1d. Drop the now-redundant table. No CASCADE -- its only FK
    // (device_user_map_user_id_fkey) is on THIS table referencing
    // core.users, not the other way around, so nothing else references
    // hr.device_user_map itself.
    await queryRunner.query(`DROP TABLE hr.device_user_map;`);
  }

  public async down(): Promise<void> {
    throw new Error(
      'LinkScansByEmployeeCodeRetireDeviceUserMap is not reversible by a migration -- ' +
        'hr.device_user_map is dropped and the employee_code values copied into it are ' +
        'indistinguishable from codes set any other way afterward. Restore the database from a backup taken before this migration ran.',
    );
  }
}
