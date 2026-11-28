// [Complete the merged people page] claude_prompt.txt / PROGRESS_LOG.md v42.
//
// Find 3 turned up something the task's own wording didn't anticipate: the
// permission CODE `user_access.delete` already exists live, and is already
// granted to Owner, Admin AND Accountant -- it was seeded generically, long
// ago, as one of a standard create/read/update/delete/export/approve set
// per module (first visible in 1788507000000-AccessScopeAndPermissionDomain
// .ts, which only classifies it into a `domain`, so it must have existed
// even earlier still), never wired to any real endpoint until this task
// added one. So this migration is NOT "create the permission" against live
// `cirrus_db` -- there, it is a pure no-op (every INSERT below already
// matches what's there). It is still needed and still correct to write and
// run, for two reasons: (1) it is the durable, versioned record of this
// task's own requirement, independent of the accident that an unrelated
// earlier migration happened to seed the same code first; (2) any OTHER
// environment built from `schema_dump_29.sql` (schema-only, zero data rows
// -- see v40's own finding) plus the migration chain will NOT have this
// row at all, since the seeding migration predates the dump's cutoff and
// its data effects are not captured by a schema-only dump.
//
// Per the task's own decision 3 ("granted only to the roles named Owner
// and Admin"), this migration's own INSERTs target exactly those two role
// NAMES -- not "whoever currently holds some other permission" (unlike
// 1788522000000-TeamMembersDeletePermission.ts's dynamic-mirror pattern,
// which doesn't fit here: the task is explicit about naming Owner/Admin,
// not "mirror team_members.update's grantees"). Accountant's pre-existing
// grant on live `cirrus_db` is NOT touched or revoked by this migration --
// "Not to change: existing permissions of other roles" protects it, and
// this task never says to revoke anything, only what to newly grant.
// ON CONFLICT DO NOTHING throughout, so this stays safe to re-run.
// Data only -- no DDL, per this task's own "Not to change: the schema
// (other than the one permission migration)".
import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserAccessDeletePermission1788524000000 implements MigrationInterface {
  name = 'UserAccessDeletePermission1788524000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO core.permissions (id, module_id, action, code, description)
      SELECT gen_random_uuid(), m.id, 'delete'::core.permission_action,
             'user_access.delete', 'Delete — User Access'
      FROM core.modules m
      WHERE m.code = 'user_access'
      ON CONFLICT (code) DO NOTHING;

      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM core.roles r
      JOIN core.permissions p ON p.code = 'user_access.delete'
      WHERE r.name IN ('Owner', 'Admin')
      ON CONFLICT DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Does NOT delete the permission row itself: on live cirrus_db this
    // code predates this migration entirely (see header comment) and is
    // already held by a role (Accountant) this migration never touched --
    // deleting it here would be reverting something this migration didn't
    // do. Only the two grants this migration's own up() added are removed.
    await queryRunner.query(`
      DELETE FROM core.role_permissions
      WHERE permission_id = (SELECT id FROM core.permissions WHERE code = 'user_access.delete')
        AND role_id IN (SELECT id FROM core.roles WHERE name IN ('Owner', 'Admin'));
    `);
  }
}
