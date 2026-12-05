import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2 Backend
// Workflow Implementation"), Part 2.5: "If a new permission is
// genuinely required, add it through the existing permission
// mechanism and document the exact permission key and intended roles.
// Do not silently assign it to every role." -- same two-step pattern
// this codebase already uses elsewhere (e.g.
// 1788531000000-SalesRevisePermission.ts): this migration creates ONLY
// the permission code row. No core.role_permissions row is inserted by
// this migration -- granting it to any role is a separate decision,
// intentionally deferred for explicit approval (see this feature's own
// implementation report).
//
// Permission key: 'damaged_items.manage'. Two-segment module.action,
// matching this codebase's own dominant convention (most permission
// codes here, e.g. requisitions.create/stock_adjustments.create, are
// two-segment -- the one three-segment exception,
// inventory.alerts.manage, was a literal instruction from that task,
// not the general pattern). Covers both lifecycle actions this task
// asks to gate (damaged -> good, damaged -> deactivated) as a single
// permission, not two -- both are the same "authorized user resolves a
// damaged item" capability, and splitting it into two permissions for
// one small feature would be unnecessary granularity this task's own
// "do not grant permissions broadly" instruction is not asking for
// either.
//
// A new module ('damaged_items') is created for it, the same
// sibling-module pattern 1796185000000-LowStockAlertsModule.ts already
// used for a similarly self-contained new feature, rather than forcing
// it under an existing resource module (requisitions/returns/sales)
// whose own action-enum rows are already taken by that resource's own
// create/read/approve permissions.
//
// core.permissions.action is a NOT NULL enum (core.permission_action:
// create/read/update/delete/approve/export/revise) with no 'manage'
// value -- 'update' is used as the closest existing semantic fit, same
// reasoning and same precedent as inventory.alerts.manage (see
// 1796185000000-LowStockAlertsModule.ts's own comment on this exact
// point): PermissionsService/PermissionGuard authorize purely by
// matching the free-text `code` column, not `action`, so this enum
// value has zero runtime authorization effect.
//
// Intended roles (NOT granted by this migration -- documented here for
// the approval decision this task's own §2.5 asks for): Admin, Manager,
// Owner -- mirroring exactly the precedent set by
// 1788512000000-InventorySysPermissionCodes.ts's own Decision 1 for
// stock_operations.create/stock_adjustments.create ("no approval
// workflow exists for either action... Admin/Manager/Owner only"),
// since resolving a damaged item (crediting stock back, or permanently
// removing it from use) is the same class of unsupervised, irreversible
// inventory action as those two.
export class DamagedItemsPermission1796188000000 implements MigrationInterface {
  name = 'DamagedItemsPermission1796188000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO core.modules (id, code, name, description, sort_order)
      SELECT gen_random_uuid(), 'damaged_items', 'Damaged Inventory',
             'Damaged-item quarantine lifecycle: resolving a damaged return quantity to good or deactivating it permanently (v232 Phase 2)',
             (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM core.modules)
      WHERE NOT EXISTS (SELECT 1 FROM core.modules WHERE code = 'damaged_items');

      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, 'update'::core.permission_action,
             'damaged_items.manage',
             'Manage — Damaged Inventory',
             'field'::core.permission_domain
      FROM core.modules m
      WHERE m.code = 'damaged_items'
      ON CONFLICT (code) DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Deleting the 'damaged_items' module cascades to its one permission
    // row (core.permissions.module_id ON DELETE CASCADE) and from there
    // to core.role_permissions (also ON DELETE CASCADE) -- same precedent
    // as 1796185000000-LowStockAlertsModule.ts's own down(). This
    // migration's own up() never inserted a role_permissions row, so
    // there is nothing of its own to protect against orphaning here --
    // unlike SalesRevisePermission's down(), a plain DELETE (not a
    // conditional one) is safe.
    await queryRunner.query(`
      DELETE FROM core.modules WHERE code = 'damaged_items';
    `);
  }
}
