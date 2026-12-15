// [Employee CRUD closure] Adds the one missing permission code
// (claude_prompt.txt / PROGRESS_LOG.md v34) -- `team_members` already had
// read/create/update (1788503000000-PermissionGuardRolloutGaps.ts), never
// delete, because there was no DELETE endpoint to guard until this task.
// Granted to whichever role(s) hold `team_members.update` TODAY, read from
// core.role_permissions itself rather than a hard-coded role-name list (the
// task's own Find 1 instruction) -- confirmed live that's Owner/Admin/
// Manager, same as every other `team_members.*` grant, but this migration
// doesn't hard-code that: it re-derives it at run time, so a future
// `team_members.update` grant is automatically mirrored onto `.delete` too
// (not just equal at the moment this migration happens to run).
// ON CONFLICT DO NOTHING throughout, same defensive convention as
// 1788503000000, so this stays safe to re-run.
// Data only -- no DDL, per this task's own "Not to change: the schema".
import { MigrationInterface, QueryRunner } from 'typeorm';

export class TeamMembersDeletePermission1788522000000 implements MigrationInterface {
  name = 'TeamMembersDeletePermission1788522000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO core.permissions (id, module_id, action, code, description)
      SELECT gen_random_uuid(), m.id, 'delete'::core.permission_action,
             'team_members.delete', 'Delete — Team Members'
      FROM core.modules m
      WHERE m.code = 'team_members'
      ON CONFLICT (code) DO NOTHING;

      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT rp.role_id, p.id
      FROM core.role_permissions rp
      JOIN core.permissions existing ON existing.id = rp.permission_id AND existing.code = 'team_members.update'
      JOIN core.permissions p ON p.code = 'team_members.delete'
      ON CONFLICT DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // core.role_permissions.permission_id is ON DELETE CASCADE off
    // core.permissions, so removing the permission row alone is complete.
    await queryRunner.query(`
      DELETE FROM core.permissions WHERE code = 'team_members.delete';
    `);
  }
}
