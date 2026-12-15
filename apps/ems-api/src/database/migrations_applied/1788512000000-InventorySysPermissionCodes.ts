// Migration (inventory_sys/ems-backend merge, step 3 — user decisions
// finalized against v116's design-only permission matrix): adds the 18
// new core.permissions rows the design identified, plus their
// core.role_permissions grants. This is schema/data prep only — it does
// NOT wire any PermissionGuard onto a live inventory_sys route (that's a
// future "move module" task, explicitly blocked on the service-account
// grant documented in PROGRESS_LOG.md being live first).
//
// 7 new core.modules rows, one per new code prefix (borrowing,
// stock_operations, stock_adjustments, stock_transfers,
// stock_reservations, requisitions, purchase_receipts) — NOT a reuse of
// the existing 'inventory'/'procurement' modules, confirmed necessary the
// hard way: a first attempt at this migration tried reusing those two
// existing modules (matching by domain) and failed live with a real
// constraint violation — core.permissions has a UNIQUE (module_id,
// action) index (idx_permissions_module_action), and 'inventory'/
// 'procurement' already hold a row for every action value that exists
// (create/read/update/delete/approve/export), so no module can hold a
// second permission of an action it already has. This is exactly
// 1788499000000-WorkAssignmentsPermissionModule.ts's own precedent (one
// new module per genuinely distinct resource), just not recognized as
// required here until the live constraint said so directly.
//
// purchase_receipts.complete (as literally named in the original decision)
// could not be created as specified -- core.permissions.action is a
// Postgres enum (create/read/update/delete/approve/export) with no
// 'complete' member, and every existing row's action exactly mirrors its
// code's own suffix. Resolved with the user directly: renamed to
// purchase_receipts.approve (action = 'approve') -- still a new, distinct
// code (not a reuse of procurement.approve, preserving Decision 4's own
// intent), while fitting the existing enum and invariant cleanly.
//
// Written defensively (WHERE NOT EXISTS / ON CONFLICT DO NOTHING
// throughout, role/module ids resolved by name/code rather than
// hardcoded), matching 1788499000000-WorkAssignmentsPermissionModule.ts's
// own precedent exactly.
import { MigrationInterface, QueryRunner } from 'typeorm';

const NEW_MODULES = [
  ['borrowing', 'Borrowing', 'Tool/equipment borrowing checkout and return (inventory_sys)'],
  ['stock_operations', 'Stock Operations', 'Direct, no-workflow stock receipt/issue/return actions (inventory_sys)'],
  ['stock_adjustments', 'Stock Adjustments', 'Manual stock quantity corrections (inventory_sys)'],
  ['stock_transfers', 'Stock Transfers', 'Stock transfers between warehouses (inventory_sys)'],
  ['stock_reservations', 'Stock Reservations', 'Stock holds backing ems-backend\'s job-parts material request/issue/use/return flow (inventory_sys)'],
  ['requisitions', 'Requisitions', 'Internal material requisition requests (inventory_sys)'],
  ['purchase_receipts', 'Purchase Receipts', 'Supplier delivery receiving and completion (inventory_sys)'],
] as const;

export class InventorySysPermissionCodes1788512000000 implements MigrationInterface {
  name = 'InventorySysPermissionCodes1788512000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    let nextSortOrder: number = (
      await queryRunner.query(`SELECT COALESCE(MAX(sort_order), 0) AS max FROM core.modules`)
    )[0].max;

    for (const [code, name, description] of NEW_MODULES) {
      nextSortOrder += 1;
      await queryRunner.query(
        `
        INSERT INTO core.modules (id, code, name, description, sort_order)
        SELECT gen_random_uuid(), $1, $2, $3, $4
        WHERE NOT EXISTS (SELECT 1 FROM core.modules WHERE code = $1);
        `,
        [code, name, description, nextSortOrder],
      );
    }

    await queryRunner.query(`
      -- field-domain codes, each linked to its own new module above.
      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, a.action::core.permission_action,
             m.code || '.' || a.action,
             initcap(a.action) || ' — ' || m.name,
             'field'::core.permission_domain
      FROM core.modules m
      JOIN (VALUES
        ('borrowing', 'create'), ('borrowing', 'read'), ('borrowing', 'update'),
        ('stock_operations', 'create'),
        ('stock_adjustments', 'create'),
        ('stock_transfers', 'create'), ('stock_transfers', 'read'), ('stock_transfers', 'update'),
        ('stock_reservations', 'create'), ('stock_reservations', 'read'), ('stock_reservations', 'update'),
        ('requisitions', 'create'), ('requisitions', 'read'), ('requisitions', 'approve')
      ) AS a(module_prefix, action) ON a.module_prefix = m.code
      ON CONFLICT (code) DO NOTHING;

      -- 'issue' is not a core.permission_action enum value -- requisitions.
      -- issue needs its own insert, cast to 'update' (not 'approve' --
      -- the requisitions module already holds an 'approve'-action row for
      -- requisitions.approve itself, and idx_permissions_module_action is
      -- UNIQUE (module_id, action), so a second 'approve' row on the same
      -- module is impossible, confirmed live the hard way on this exact
      -- migration's first real run. 'update' is unused by this module and
      -- also the better semantic fit regardless: issuing transitions an
      -- existing requisition's state, the same shape as any other .update
      -- action elsewhere in this table -- the code column, not action, is
      -- what keeps it a genuinely distinct permission from
      -- requisitions.approve).
      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, 'update'::core.permission_action,
             'requisitions.issue', 'Issue — Requisitions', 'field'::core.permission_domain
      FROM core.modules m
      WHERE m.code = 'requisitions'
      ON CONFLICT (code) DO NOTHING;

      -- office-domain codes -> the new 'purchase_receipts' module.
      -- purchase_receipts.complete -> purchase_receipts.approve (see this
      -- file's own top comment for why).
      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, a.action::core.permission_action,
             'purchase_receipts.' || a.action,
             initcap(a.action) || ' — Purchase Receipts',
             'office'::core.permission_domain
      FROM core.modules m
      CROSS JOIN (VALUES ('create'), ('read'), ('approve')) AS a(action)
      WHERE m.code = 'purchase_receipts'
      ON CONFLICT (code) DO NOTHING;
    `);

    await queryRunner.query(`
      -- Decision 1: no approval workflow exists for either action, so this
      -- is the only check in the flow -- Admin/Manager/Owner only.
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Admin', 'Manager', 'Owner')
        AND p.code IN ('stock_operations.create', 'stock_adjustments.create')
      ON CONFLICT DO NOTHING;

      -- Decision 2a: the stock-moving status transition -- Admin/Manager/
      -- Owner only.
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Admin', 'Manager', 'Owner')
        AND p.code = 'stock_transfers.update'
      ON CONFLICT DO NOTHING;

      -- Decision 2b: consume is the exact call ems-backend's job-parts "use
      -- material" flow depends on today -- must not be Admin-tier-only.
      -- First direct permission grant Technician has ever held (confirmed
      -- live before writing this: 0 rows previously) -- a deliberate break
      -- from "Technician carries no permissions of its own," per this
      -- decision's own explicit role list, not an oversight.
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Admin', 'Manager', 'Owner', 'Staff', 'Technician')
        AND p.code = 'stock_reservations.update'
      ON CONFLICT DO NOTHING;

      -- Decision 3: same roles as .approve for now -- no dedicated store/
      -- warehouse role exists in core.roles (re-confirmed live: still 7
      -- roles, unchanged since v116).
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Admin', 'Manager', 'Owner')
        AND p.code IN ('requisitions.approve', 'requisitions.issue')
      ON CONFLICT DO NOTHING;

      -- Decision 4: matches procurement.approve's live grantees exactly
      -- (confirmed before writing this: Accountant, Admin, Manager, Owner).
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Accountant', 'Admin', 'Manager', 'Owner')
        AND p.code = 'purchase_receipts.approve'
      ON CONFLICT DO NOTHING;

      -- Codes not covered by a numbered decision: v116's own default tier
      -- reasoning applied directly. field-domain create/read/update (not an
      -- approval/finalization action) -> same broad access as
      -- inventory.create/.read (confirmed live grantees: create =
      -- Admin/Manager/Owner/Staff; read adds Accountant/Viewer).
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Admin', 'Manager', 'Owner', 'Staff')
        AND p.code IN (
          'borrowing.create', 'borrowing.update',
          'stock_transfers.create',
          'stock_reservations.create',
          'requisitions.create'
        )
      ON CONFLICT DO NOTHING;

      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Accountant', 'Admin', 'Manager', 'Owner', 'Staff', 'Viewer')
        AND p.code IN (
          'borrowing.read',
          'stock_transfers.read',
          'stock_reservations.read',
          'requisitions.read'
        )
      ON CONFLICT DO NOTHING;

      -- office-domain create/read (not covered by a numbered decision) ->
      -- same tier as procurement.create/.read (confirmed live grantees:
      -- create = Accountant/Admin/Manager/Owner, no Staff; read adds
      -- Viewer, still no Staff -- office domain, unlike inventory's field
      -- domain).
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Accountant', 'Admin', 'Manager', 'Owner')
        AND p.code = 'purchase_receipts.create'
      ON CONFLICT DO NOTHING;

      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Accountant', 'Admin', 'Manager', 'Owner', 'Viewer')
        AND p.code = 'purchase_receipts.read'
      ON CONFLICT DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Deleting the 7 new modules cascades to their permissions
    // (core.permissions.module_id ON DELETE CASCADE, confirmed live) and
    // from there to core.role_permissions (also ON DELETE CASCADE,
    // confirmed live) -- a single delete per module is sufficient and
    // complete, matching 1788499000000's own down() precedent.
    await queryRunner.query(`
      DELETE FROM core.modules WHERE code = ANY(ARRAY[
        'borrowing', 'stock_operations', 'stock_adjustments', 'stock_transfers',
        'stock_reservations', 'requisitions', 'purchase_receipts'
      ]);
    `);
  }
}
