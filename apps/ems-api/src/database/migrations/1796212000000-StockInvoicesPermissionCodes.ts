import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Align stock_invoices with the stock-system form,
// add invoice routes and permissions in ems-backend, hide invoice sales
// from the Approval Center"), section 3. Same defensive style as
// migrations_applied/1788512000000-InventorySysPermissionCodes.ts
// (WHERE NOT EXISTS / ON CONFLICT DO NOTHING throughout, ids resolved by
// name/code, not hardcoded). NOT RUN by this task -- the owner runs
// `npm run migration:run` himself.
//
// 8 codes requested (create/read/update/submit/approve/reject/cancel/
// deliver, no delete) but core.permissions has a UNIQUE (module_id,
// action) index and core.permission_action only has 7 values (create,
// read, update, delete, approve, export, revise) -- confirmed against
// database/schema_dump_66(with_data).sql. Avoiding 'delete' entirely (so
// no row's own action column ever reads 'delete' for this feature, matching
// the task's "there is no delete permission") leaves 6 usable action
// values, one short of the 8 codes needed on a single module -- the same
// situation 1788512000000 hit with requisitions.issue, resolved there by
// casting to a differently-named action on the SAME module. Here there is
// no spare action left on one module at all, so (mirroring that file's own
// broader precedent of adding a new module per genuinely distinct resource
// once a module's own action slots run out) this migration uses two new
// core.modules rows:
//   - 'invoices': invoices.create (create), invoices.read (read),
//     invoices.update (update), invoices.approve (approve),
//     invoices.reject (cast to 'revise' -- rejecting sends the invoice back
//     for changes, the same "send back to be revised" shape 'revise' names
//     elsewhere), invoices.submit (cast to 'export' -- the only action
//     value left on this module; 'submit' has no closer semantic match in
//     this enum, reported here as a judgment call for review).
//   - 'invoice_lifecycle': invoices.cancel (cast to 'update' -- a status
//     transition, same reasoning 1788512000000 used for requisitions.issue),
//     invoices.deliver (cast to 'approve' -- a terminal, one-way completion
//     step, the closest semantic fit left). A second module's own action
//     slots are independent of the first (UNIQUE is per module_id), so
//     reusing 'update'/'approve' here does not collide with the 'invoices'
//     module's own rows.
// The `code` column (what @RequirePermission() actually checks) is exactly
// the 8 strings the task asked for in both cases; the module split and the
// action-value choices are purely an internal core.permissions bookkeeping
// detail, invisible to the application.
const NEW_MODULES = [
  ['invoices', 'Invoices', 'Stock invoices (stock_invoices schema) issued from the stock-system sale form'],
  ['invoice_lifecycle', 'Invoice Lifecycle', 'Cancel/deliver actions on stock invoices -- a separate module only because core.permissions ran out of distinct action values on the invoices module itself'],
] as const;

export class StockInvoicesPermissionCodes1796212000000 implements MigrationInterface {
  name = 'StockInvoicesPermissionCodes1796212000000';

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
      -- 'invoices' module: codes whose code suffix matches a real action value directly.
      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, a.action::core.permission_action,
             'invoices.' || a.action,
             initcap(a.action) || ' — Invoices',
             'field'::core.permission_domain
      FROM core.modules m
      CROSS JOIN (VALUES ('create'), ('read'), ('update'), ('approve')) AS a(action)
      WHERE m.code = 'invoices'
      ON CONFLICT (code) DO NOTHING;

      -- invoices.reject -> action 'revise' (no 'reject' action value exists;
      -- 'revise' is the closest fit and is not otherwise used by this module).
      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, 'revise'::core.permission_action,
             'invoices.reject', 'Reject — Invoices', 'field'::core.permission_domain
      FROM core.modules m
      WHERE m.code = 'invoices'
      ON CONFLICT (code) DO NOTHING;

      -- invoices.submit -> action 'export' (no 'submit' action value exists;
      -- the only action left unused on this module -- see this file's own
      -- top comment for why this is a judgment call, not a confirmed fit).
      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, 'export'::core.permission_action,
             'invoices.submit', 'Submit — Invoices', 'field'::core.permission_domain
      FROM core.modules m
      WHERE m.code = 'invoices'
      ON CONFLICT (code) DO NOTHING;

      -- 'invoice_lifecycle' module: no 'cancel'/'deliver' action values exist
      -- either; cast to 'update'/'approve' respectively (see top comment).
      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, 'update'::core.permission_action,
             'invoices.cancel', 'Cancel — Invoices', 'field'::core.permission_domain
      FROM core.modules m
      WHERE m.code = 'invoice_lifecycle'
      ON CONFLICT (code) DO NOTHING;

      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, 'approve'::core.permission_action,
             'invoices.deliver', 'Deliver — Invoices', 'field'::core.permission_domain
      FROM core.modules m
      WHERE m.code = 'invoice_lifecycle'
      ON CONFLICT (code) DO NOTHING;
    `);

    await queryRunner.query(`
      -- Role grants: mirrors the task's own 3-bucket instruction exactly
      -- for the 4 codes it names (create/update-type ~ requisitions.create's
      -- grantees; read ~ requisitions.read's; approve/reject ~
      -- requisitions.approve's). submit/cancel/deliver are not named in any
      -- of the task's 3 buckets -- a judgment call, reported here for
      -- review: submit is treated as a create/update-tier action (the same
      -- actor who can build and edit a draft can send it in), cancel and
      -- deliver are treated as approve-tier actions (both are one-way,
      -- irreversible lifecycle steps, the same tier as approve/reject).

      -- create/update/submit ~ requisitions.create (Admin/Manager/Owner/Staff).
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Admin', 'Manager', 'Owner', 'Staff')
        AND p.code IN ('invoices.create', 'invoices.update', 'invoices.submit')
      ON CONFLICT DO NOTHING;

      -- read ~ requisitions.read (Accountant/Admin/Manager/Owner/Staff/Viewer).
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Accountant', 'Admin', 'Manager', 'Owner', 'Staff', 'Viewer')
        AND p.code = 'invoices.read'
      ON CONFLICT DO NOTHING;

      -- approve/reject/cancel/deliver ~ requisitions.approve (Admin/Manager/Owner).
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Admin', 'Manager', 'Owner')
        AND p.code IN ('invoices.approve', 'invoices.reject', 'invoices.cancel', 'invoices.deliver')
      ON CONFLICT DO NOTHING;
    `);
  }

  // Deleting the 2 new modules cascades to their permissions
  // (core.permissions.module_id ON DELETE CASCADE) and from there to
  // core.role_permissions (also ON DELETE CASCADE) -- same precedent as
  // 1788512000000's own down().
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM core.modules WHERE code = ANY(ARRAY['invoices', 'invoice_lifecycle']);
    `);
  }
}
