// Stage 5 of merging hr.team_members into core.users (per claude_prompt.txt
// / PROGRESS_LOG.md v17-v22) -- the point of no return for the old table.
// Drops hr.team_members and replaces it with a read-only compatibility
// view of the same name and old column shape, sourced from
// core.users WHERE is_employee = true, so the two remaining readers
// (cirrusweb/backend's public team page, and a handful of scripts) keep
// working unchanged. The data is not real.
//
// Live-DB facts gathered before writing this file (full detail in
// PROGRESS_LOG.md v23):
//   - 0 foreign keys reference hr.team_members(id) any more (all 38 moved
//     to core.users(id) in Stage 3).
//   - 0 external (deptype = 'n') catalog dependents on hr.team_members --
//     no view, function, or anything else depends on it.
//   - 21 hr.team_members rows, all 21 have a matching core.users row with
//     is_employee = true (0 missing).
//   - hr.team_members' relacl is NULL today -- no explicit GRANT exists
//     beyond the owner's own implicit privileges. Step 2 below still reads
//     it generically via aclexplode() rather than hardcoding "nothing to
//     grant", so this migration stays correct if that ever changes before
//     it's run.
//   - ems-backend code search: every remaining mention of hr.team_members
//     anywhere in apps/ems-api/src (outside database/migrations) is a
//     comment -- zero actual code/SQL references hr.team_members any
//     more (Stage 4 already switched the only two real ones, in
//     permissions.service.ts). Nothing to fix here.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CoreUsersMergeStage5TeamMembersView1788518000000 implements MigrationInterface {
  name = 'CoreUsersMergeStage5TeamMembersView1788518000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Safety checks -- abort the whole migration (via the runner's
    // transaction) if any fails.
    await queryRunner.query(`
      DO $$
      DECLARE
        fk_count int;
        dependent_count int;
        missing_count int;
      BEGIN
        SELECT count(*) INTO fk_count
        FROM pg_constraint con
        JOIN pg_class reftbl ON reftbl.oid = con.confrelid
        JOIN pg_namespace refns ON refns.oid = reftbl.relnamespace
        WHERE con.contype = 'f' AND refns.nspname = 'hr' AND reftbl.relname = 'team_members';
        IF fk_count > 0 THEN
          RAISE EXCEPTION 'Stage 5 safety check failed: % foreign key(s) still reference hr.team_members(id). Aborting.', fk_count;
        END IF;

        SELECT count(*) INTO dependent_count
        FROM pg_depend
        WHERE refobjid = 'hr.team_members'::regclass
          AND refclassid = 'pg_class'::regclass
          AND deptype = 'n';
        IF dependent_count > 0 THEN
          RAISE EXCEPTION 'Stage 5 safety check failed: % other catalog object(s) (view/function/etc.) still depend on hr.team_members. Aborting.', dependent_count;
        END IF;

        SELECT count(*) INTO missing_count
        FROM hr.team_members tm
        WHERE NOT EXISTS (
          SELECT 1 FROM core.users u WHERE u.id = tm.id AND u.is_employee = true
        );
        IF missing_count > 0 THEN
          RAISE EXCEPTION 'Stage 5 safety check failed: % hr.team_members row(s) have no matching core.users row with is_employee = true. Aborting.', missing_count;
        END IF;
      END $$;
    `);

    // 2. Read the table's grants (ACL) from the catalog into a temp table,
    // so they survive past the DROP TABLE in step 3 and can be applied to
    // the view in step 4. Reads whatever is actually there at run time
    // (not hardcoded to today's empty ACL).
    //
    // No COALESCE to '{}'::aclitem[] -- that literal is a zero-dimension
    // empty array, and aclexplode() requires its input to be either NULL
    // or a genuine one-dimensional array; a zero-dimension array fails
    // with "ACL arrays must be one-dimensional" (confirmed live against
    // cirrus_db, where relacl really is NULL today). Passing c.relacl
    // directly is correct: aclexplode(NULL) itself returns zero rows (its
    // own NULL handling), which is exactly "no grants to read" -- the
    // same outcome the COALESCE was trying, and incorrectly failing, to
    // produce.
    await queryRunner.query(`
      CREATE TEMP TABLE stage5_saved_grants AS
      SELECT a.grantee::regrole::text AS grantee, a.privilege_type AS privilege
      FROM pg_class c
      CROSS JOIN LATERAL aclexplode(c.relacl) AS a
      WHERE c.oid = 'hr.team_members'::regclass;
    `);

    // 3. Drop the table -- no CASCADE, so this fails loudly if the safety
    // checks above somehow missed a real dependent.
    await queryRunner.query(`DROP TABLE hr.team_members;`);

    // 4. Create the read-only compatibility view -- explicit column list,
    // old names and order, old types via the source expression. role <-
    // job_title, avatar <- avatar_url, user_id <- computed from can_login
    // (the same contract Stage 4's TeamMember.userId getter already
    // reproduces in code), created_by <- NULL::uuid (no equivalent column
    // on core.users any more). password_hash, external_subject,
    // employee_code, is_active, can_login, last_login_at are not exposed.
    //
    // No INSTEAD OF trigger, no rule. First attempt (just the expression
    // columns user_id/created_by, no DISTINCT) was tried in the throwaway
    // test below and found insufficient: Postgres's auto-updatable-view
    // rule disqualifies expression columns from being individually
    // targeted (so a plain INSERT already failed, "cannot insert into
    // column ... of view"), but it does NOT disqualify the view as a
    // whole for UPDATE of its OTHER, simple columns, or for DELETE --
    // both went through to core.users undetected in that first attempt.
    // SELECT DISTINCT is explicitly one of the constructs that disqualify
    // a view from being "simple" at all (same list as WITH/GROUP BY/
    // HAVING/LIMIT/OFFSET/set-ops) -- adding it (a no-op on the actual
    // rows returned, since id is already unique per row) makes
    // INSERT, UPDATE and DELETE all fail outright. Confirmed live in the
    // throwaway database test (PROGRESS_LOG.md v23) both before (without
    // DISTINCT, UPDATE/DELETE wrongly succeeded) and after this fix.
    await queryRunner.query(`
      CREATE VIEW hr.team_members AS
      SELECT DISTINCT
        id,
        name,
        job_title AS role,
        department,
        email,
        phone,
        address,
        city,
        country,
        employment_type,
        status,
        start_date,
        notes,
        avatar_url AS avatar,
        CASE WHEN can_login THEN id END AS user_id,
        is_technician,
        access_scope,
        NULL::uuid AS created_by,
        created_at,
        updated_at
      FROM core.users
      WHERE is_employee = true;
    `);

    // Apply the saved grants to the view -- SELECT only, even if the old
    // table had INSERT/UPDATE/DELETE for some grantee.
    await queryRunner.query(`
      DO $$
      DECLARE
        g RECORD;
      BEGIN
        FOR g IN SELECT DISTINCT grantee FROM stage5_saved_grants WHERE privilege = 'SELECT' LOOP
          EXECUTE format('GRANT SELECT ON hr.team_members TO %I', g.grantee);
        END LOOP;
      END $$;
    `);

    await queryRunner.query(`
      COMMENT ON VIEW hr.team_members IS 'Read-only compatibility view over core.users (is_employee = true) -- the real table was dropped in Stage 5 of the hr.team_members/core.users merge.';
    `);

    await queryRunner.query(`DROP TABLE stage5_saved_grants;`);
  }

  public async down(): Promise<void> {
    throw new Error(
      'Stage 5 (CoreUsersMergeStage5TeamMembersView) is not reversible by a migration -- ' +
        'hr.team_members was dropped and its rows are gone. Restore the database from a backup taken before this migration ran.',
    );
  }
}
