import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirement 3.1 item 6/7/8: "Add @RequirePermission to approve and
// reject endpoints... use the existing permission naming conventions and
// permission infrastructure... ensure the relevant permissions are
// registered and usable through the existing authorization system."
//
// `requisitions.approve` already exists (1788512000000-
// InventorySysPermissionCodes.ts) and is already granted to Admin/Manager/
// Owner -- this migration only needs to wire it onto the controller
// (requisitions.controller.ts), no new permission row for approve itself.
//
// `requisitions.reject` does not exist and needs its own new row, for the
// exact reason this same prior migration's own comment already documents
// for `requisitions.issue`: core.permissions has a UNIQUE(module_id,
// action) index, and the `requisitions` module already holds a row for
// 'create', 'read', 'approve' (requisitions.approve itself), and 'update'
// (requisitions.issue, cast there for the same reason) -- so reject cannot
// reuse 'approve' (already taken on this module) or 'update' (also
// already taken). Of the two action values genuinely still free on this
// module (`delete`, `revise`), 'revise' is used here: rejecting a
// requisition is a decision that revises its pending status, the closer
// semantic fit of the two -- though, per that same prior migration's own
// documented principle, `code` (not `action`) is the only column with any
// real authorization effect; `action` is schema bookkeeping only. 'revise'
// itself already exists on core.permission_action (added by
// 1788530000000-SalesReviseAction.ts for sales.revise) -- no enum change
// needed here.
//
// Granted to the exact same roles as requisitions.approve (Admin/Manager/
// Owner, per 1788512000000's own Decision 3) -- reject is the natural
// counterpart to approve, and "preserve current requisition workflow
// behavior and existing permissions" argues for mirroring its existing
// authorization tier exactly, not inventing a different one.
export class RequisitionRejectPermission1796204000000 implements MigrationInterface {
  name = 'RequisitionRejectPermission1796204000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, 'revise'::core.permission_action,
             'requisitions.reject', 'Reject — Requisitions', 'field'::core.permission_domain
      FROM core.modules m
      WHERE m.code = 'requisitions'
      ON CONFLICT (code) DO NOTHING;

      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Admin', 'Manager', 'Owner')
        AND p.code = 'requisitions.reject'
      ON CONFLICT DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Explicit delete of the role_permissions row(s) first -- found live,
    // not assumed, by actually running this down() against a disposable
    // database: core.role_permissions.permission_id's FK does not cascade
    // from a plain `DELETE FROM core.permissions` the way
    // core.modules -> core.permissions does elsewhere in this codebase
    // (e.g. 1796185000000-LowStockAlertsModule.ts's own down(), which
    // deletes the MODULE and relies on a documented cascade from there --
    // a different FK path than this migration's, which never created a
    // new module).
    await queryRunner.query(`
      DELETE FROM core.role_permissions WHERE permission_id IN (
        SELECT id FROM core.permissions WHERE code = 'requisitions.reject'
      );
      DELETE FROM core.permissions WHERE code = 'requisitions.reject';
    `);
  }
}
