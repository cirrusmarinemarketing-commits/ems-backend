// Migration (Comprehensive Backend Authorization Audit, Security
// Remediation and Flutter Compatibility Verification, claude_prompt.txt
// v224 -- Phase C / Finding 3): backfills `core.user_accounts.access_scope`
// for every row that is currently NULL.
//
// [Investigation, not a code-behavior change] `PermissionsService.
// assertPermission()`'s domain/access-scope check
// (`if (scope && scope !== 'hybrid' && scope !== '${domain}_only')`)
// deliberately does nothing when `scope` is null -- confirmed by a real,
// existing, explicit test (permissions.service.spec.ts: "null access
// scope (unrestricted/non-human account) -- bypasses the domain check
// entirely"). That test's own name states the intended meaning: an
// unrestricted scope is for a NON-HUMAN (system/service) account, not
// for an ordinary employee whose scope was simply never configured.
//
// Confirmed this round that `core.user_accounts.access_scope` has NO
// DEFAULT and is nullable, and -- checked directly against the actual
// data in the schema dump, not assumed -- 9 of the 12 real human
// accounts currently have it NULL (including the Technician test
// account used throughout this session's live testing). None of those
// 9 is a non-human/system account; no such row exists in
// `core.user_accounts` at all today. This is "an incorrectly configured
// default" (per this round's own Phase C question), not a deliberate
// unrestricted setting for these specific rows -- the intended
// unrestricted-scope use case (a real non-human account) simply hasn't
// been created yet, so every currently-null row is actually an
// oversight. It directly weakens defense-in-depth for the Finding 1/2/4
// controller-level fixes elsewhere in this round: an 'office'-domain
// permission like `payroll.read` should have been additionally blocked
// by access-scope for a field-side Technician account, and would have
// been, had their scope been correctly backfilled after the
// core.users/core.user_accounts merge -- it never was.
//
// Per this round's own "Do not arbitrarily change its meaning without
// tracing all current callers and business rules": this migration does
// NOT change what null means, and does NOT touch the schema or
// PermissionsService's own logic at all -- it only backfills DATA,
// using the exact same business rule migration 1788507000000 already
// established and already applied to the (separate, now-superseded)
// `hr.team_members.access_scope` column: field_only for anyone holding
// the role literally named 'Technician', office_only otherwise. Exactly
// like that migration, this NEVER sets 'hybrid' -- that remains a
// deliberate, manual, per-person decision, never auto-assigned. Only
// rows that are currently NULL are touched; any row a human has already
// set explicitly (confirmed 3 of 12: all 'hybrid') is left completely
// alone, idempotent by construction (re-running finds nothing left to
// backfill).
import { MigrationInterface, QueryRunner } from 'typeorm';

export class BackfillUserAccountAccessScope1796180000000 implements MigrationInterface {
  name = 'BackfillUserAccountAccessScope1796180000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE core.user_accounts ua
      SET access_scope = 'field_only'
      WHERE ua.access_scope IS NULL
        AND EXISTS (
          SELECT 1
          FROM core.user_roles ur
          JOIN core.roles r ON r.id = ur.role_id
          WHERE ur.user_id = ua.user_id AND r.name = 'Technician'
        );

      UPDATE core.user_accounts ua
      SET access_scope = 'office_only'
      WHERE ua.access_scope IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // There is no marker distinguishing a row this migration set from a
    // row that already had the same value some other way (unlike the
    // salary-data migration's notes marker) -- a true revert cannot
    // reliably restore "was NULL before" without recording which rows
    // those were. This intentionally does NOT attempt to set anything
    // back to NULL (doing so by guessing would risk reverting a
    // legitimate manual change made after this migration ran). Reverting
    // this migration is a documented no-op; restoring the pre-migration
    // NULL state, if ever genuinely needed, must be done by hand against
    // a specific, verified list of user_ids.
  }
}
