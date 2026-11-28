// Implement -- Quotation Permissions & Accepted Immutability (claude_prompt.txt,
// 2026-11-13): second of two migrations adding `sales.revise` -- see
// 1788530000000-SalesReviseAction.ts for why the 'revise' action value had
// to be added first, in its own migration, before it could be used here.
//
// Per the task's own explicit instruction: "Do not grant it to any role" and
// "Do not change existing role assignments" -- this migration inserts the
// permission row and nothing else. No `core.role_permissions` INSERT. Which
// role(s) eventually receive it is a separate, explicitly-approved decision
// for a later round, same two-step pattern this codebase already uses for
// "create the permission" vs. "grant it to named roles" (e.g.
// 1788524000000-UserAccessDeletePermission.ts).
//
// `domain` is copied from `sales.approve`'s existing value via a subquery
// rather than left at the column's own default ('shared') or hardcoded --
// confirmed directly against the schema dump's data that `sales.approve`'s
// actual domain is 'office', not the default, so relying on the default
// here would give `sales.revise` different access-scope behavior than the
// permission the task explicitly says to copy it from.
//
// Data only -- no further DDL beyond the previous migration's enum value.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class SalesRevisePermission1788531000000 implements MigrationInterface {
  name = 'SalesRevisePermission1788531000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, 'revise'::core.permission_action,
             'sales.revise', 'Revise — Sales',
             (SELECT domain FROM core.permissions WHERE code = 'sales.approve')
      FROM core.modules m
      WHERE m.code = 'sales'
      ON CONFLICT (code) DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Only removes the permission row if nothing has been granted against
    // it yet -- if a later migration or manual grant already attached a
    // role to this code, reverting this one must not silently orphan that
    // grant's foreign key. This migration's own up() never inserted a
    // role_permissions row, so there is nothing of its own to clean up
    // there either way.
    await queryRunner.query(`
      DELETE FROM core.permissions
      WHERE code = 'sales.revise'
        AND NOT EXISTS (
          SELECT 1 FROM core.role_permissions WHERE permission_id = core.permissions.id
        );
    `);
  }
}
