import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("v229 -- Complete Stock Adjustment Authorization and
// Lifecycle Security Remediation"): all five Stock Adjustment routes
// (list/detail/create/approve/reject) were gated by JwtAuthGuard only --
// confirmed in v226/v228 and re-verified before writing this migration.
//
// Investigation (Section 3 of this round's task) found the existing
// `stock_adjustments` module/permission module already partially exists:
// `core.modules` has a row with code 'stock_adjustments' ("Manual stock
// quantity corrections (inventory_sys)"), and `core.permissions` already
// has exactly one action under it, `stock_adjustments.create` (domain
// 'field' as originally seeded), already granted to Owner/Admin/Manager/
// Accountant/Technician/Stock-Store -- but this code was NEVER wired to
// StockAdjustmentsController's POST route (confirmed by grep: zero
// references to 'stock_adjustments.create' anywhere in
// apps/ems-api/src/modules/). The module's own description tag
// "(inventory_sys)" might suggest it was scaffolded for the separate,
// legacy inventory_sys backend rather than ems-backend's own Round-11
// feature -- but the SAME tag appears on `stock_reservations`
// ("Stock holds backing ems-backend's job-parts... flow (inventory_sys)"),
// which is independently confirmed (by direct controller code) to be the
// exact, currently-enforced permission for ems-backend's own
// stock-reservations.controller.ts. The tag therefore documents where the
// underlying table/permission concept originated, not which backend
// currently uses it -- reusing the existing `stock_adjustments` module
// for ems-backend's own feature is consistent with that established
// precedent, not an assumption. No separate inventory_sys backend
// codebase exists anywhere in this repository to reference this
// permission's domain in a conflicting way (confirmed: `inventory_sys/`
// contains only `frontend/`, and that frontend's own `client.ts` comment
// already confirms its sibling backend has zero real callers left).
//
// `requisitions.approve` was explicitly investigated and NOT reused here,
// per this round's own "do not automatically assume requisitions.approve
// is interchangeable with Stock Adjustment approval" -- confirmed
// requisitions.controller.ts's own approve/reject routes are THEMSELVES
// still JwtAuthGuard-only (a separate, pre-existing, out-of-scope gap --
// "Round 4: who is allowed to approve is not decided"), so
// requisitions.approve is not even an established, currently-enforced
// precedent to copy; it is itself a dormant, unused code. Only its ROLE
// GRANT SET (Owner/Admin/Manager/Accountant/Stock-Store, deliberately
// excluding Technician) is reused below as the defensible, consistently-
// established business policy for "who approves an inventory-affecting
// document in this domain" -- not the permission code itself.
//
// --- Domain: 'shared', not 'field' -- found empirically, not assumed ---
// The original plan (and `stock_adjustments.create`'s own pre-existing
// row) used domain 'field', mirroring `requisitions.*`/
// `stock_reservations.*`. Testing this round's own integration spec
// against a scratch database caught a real, functional bug this would
// have shipped: `PermissionsService.assertPermission()` rejects a
// granted permission whose domain doesn't match the caller's own
// `access_scope` (field_only/office_only/hybrid) -- confirmed live, the
// real seeded Accountant and Stock/Store accounts both have
// `access_scope = 'office_only'`, not `field_only`. A domain of 'field'
// would therefore have silently broken create/read/approve for two of
// the six roles this migration deliberately grants them to, despite the
// grant itself existing -- the exact "granted but not actually usable"
// class of bug this whole security-remediation effort has repeatedly
// found elsewhere (v223/v224's own Finding 3). `assertPermission()`
// skips the scope check entirely only for domain 'shared'
// (`if (domain && domain !== 'shared') { ...scope check... }`) -- the
// correct choice here, since this permission set must work for both
// field-side (Technician) and office-side (Accountant, Stock/Store) role
// holders simultaneously, by design. `stock_adjustments.create`'s
// pre-existing domain is corrected from 'field' to 'shared' below for
// the same reason -- leaving it at 'field' while wiring it up for the
// first time would introduce exactly this same bug for the create route.
//
// Adds the two missing actions under the EXISTING `stock_adjustments`
// module, naming convention matching every sibling Inventory module
// (module.action):
//   - stock_adjustments.read    (list + detail)
//   - stock_adjustments.approve (approve AND reject -- see rationale in
//     the final report; no sibling workflow in this codebase splits
//     reject into its own code, so splitting one here would be inventing
//     a new policy this task explicitly warns against)
// and corrects `stock_adjustments.create`'s domain in place (its code,
// id, description, and existing role grants are untouched).
//
// Idempotent (ON CONFLICT DO NOTHING for inserts; the UPDATE is naturally
// idempotent -- setting an already-'shared' domain to 'shared' again is a
// no-op), same established pattern as
// 1788547000000-CompensationPermissionModule.ts.
export class StockAdjustmentsPermissionModule1796182000000 implements MigrationInterface {
  name = 'StockAdjustmentsPermissionModule1796182000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, a.action::core.permission_action,
             'stock_adjustments.' || a.action,
             initcap(a.action) || ' — Stock Adjustments',
             'shared'::core.permission_domain
      FROM core.modules m
      CROSS JOIN (VALUES ('read'), ('approve')) AS a(action)
      WHERE m.code = 'stock_adjustments'
      ON CONFLICT (code) DO NOTHING;

      UPDATE core.permissions SET domain = 'shared'::core.permission_domain
      WHERE code = 'stock_adjustments.create';

      -- Mirrors stock_adjustments.create's own existing grant set exactly
      -- (Owner/Admin/Manager/Accountant/Technician/Stock-Store) -- anyone
      -- already trusted to create an adjustment is trusted to read it
      -- back, and the administrative tier needs to see every employee's
      -- adjustments for oversight.
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM core.roles r
      CROSS JOIN core.permissions p
      WHERE r.name IN ('Owner', 'Admin', 'Manager', 'Accountant', 'Technician', 'Stock/Store')
        AND p.code = 'stock_adjustments.read'
      ON CONFLICT DO NOTHING;

      -- Mirrors requisitions.approve's own existing grant set exactly --
      -- the established, consistent "who approves an inventory document"
      -- tier across this domain. Technician deliberately excluded, same
      -- as every other approval-style grant in this Inventory module.
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM core.roles r
      CROSS JOIN core.permissions p
      WHERE r.name IN ('Owner', 'Admin', 'Manager', 'Accountant', 'Stock/Store')
        AND p.code = 'stock_adjustments.approve'
      ON CONFLICT DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Scoped deletes by code, not by module -- the module itself and its
    // pre-existing `.create` permission/grants predate this migration and
    // must survive a revert of just this migration's own additions.
    // core.permissions.id -> core.role_permissions.permission_id is
    // ON DELETE CASCADE (confirmed by the same established pattern
    // 1788547000000-CompensationPermissionModule.ts's own down() relies
    // on), so deleting the two new permission rows also removes exactly
    // the role grants this migration added, nothing else. `.create`'s
    // domain is restored to its original pre-migration value ('field')
    // as a true revert, not left corrected -- its existing grants/id/
    // description are otherwise untouched throughout.
    await queryRunner.query(`
      DELETE FROM core.permissions WHERE code IN ('stock_adjustments.read', 'stock_adjustments.approve');

      UPDATE core.permissions SET domain = 'field'::core.permission_domain
      WHERE code = 'stock_adjustments.create';
    `);
  }
}
