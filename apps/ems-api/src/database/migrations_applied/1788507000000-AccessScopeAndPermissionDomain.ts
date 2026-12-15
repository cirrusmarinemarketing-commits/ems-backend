// Migration (Office vs. field access scope — a second axis on top of
// role_permissions): adds `hr.team_members.access_scope` (field_only /
// office_only / hybrid) and `core.permissions.domain` (field / office /
// shared), and backfills both from live data.
//
// [Stage 0 finding, informs this migration] The leak this closes is real
// but narrower than "every field/office module crosses over" — most
// field-side controllers (technician-reports, job-parts, work-sessions)
// already have their own hr.work_assignments/ownership-based scoping
// (confirmed by reading each controller, not assumed), so an office
// account's 200 on those routes mostly returns nothing relevant. The two
// CONFIRMED clean, unscoped leaks (live-verified, real accounts, real
// data returned): `crm.*` (a real technician, Somchai Jaidee, gets a full
// unfiltered client list) and `inventory.*` (a real office Secretary,
// Waraporn Srisuk, gets the full 88-row parts catalog, unfiltered) — both
// plain CRUD controllers with zero per-caller narrowing. See
// PROGRESS_LOG.md's own entry for this task for the full trace.
//
// [Domain-tagging principle] Tagged by which side GENUINELY, currently
// relies on each code, confirmed by reading the real controller behind
// it — not by the task's own suggested module list, which named modules
// (`job_parts`, `work_sessions`) that turn out not to be separate
// `core.permissions` modules at all (both are gated by the coarser
// `inventory.*`/`work_orders.*` codes, shared with real office uses of
// those same modules). Codes with a confirmed, currently-shipped
// legitimate need on BOTH sides are `shared` — narrowing them would
// regress real functionality (e.g. `technician_reports.create`/`.read`:
// v94's office-employee report flow uses the exact same action a
// technician's own field report uses; `attendance.create`/`.read`:
// everyone, either side, clocks in for their own record).
//
// [hybrid follow-up, flagged not auto-applied] `inventory.*` is tagged
// `field` (job-parts material handling is its real, load-bearing use) —
// this is also the module real Owner/Admin/Manager-tier people manage as
// part of "full access to operational modules." Both real accounts in
// that tier today (Dev Admin, Nattapong Wongsawat) have is_technician =
// false and will backfill to office_only, which means they will lose
// inventory/job-parts access until a human explicitly sets their
// access_scope to hybrid — stated plainly here and in the task's own
// report rather than silently auto-assigned, per its explicit "hybrid is
// a deliberate per-person HR decision" instruction.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AccessScopeAndPermissionDomain1788507000000 implements MigrationInterface {
  name = 'AccessScopeAndPermissionDomain1788507000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE hr.team_member_access_scope AS ENUM ('field_only', 'office_only', 'hybrid');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;

      ALTER TABLE hr.team_members
        ADD COLUMN IF NOT EXISTS access_scope hr.team_member_access_scope NOT NULL DEFAULT 'office_only';

      -- Backfill live: field_only where is_technician, office_only otherwise.
      -- Never sets hybrid -- that stays a deliberate, manual, per-person
      -- HR decision (see this migration's own top comment).
      UPDATE hr.team_members SET access_scope = 'field_only' WHERE is_technician = true;
      UPDATE hr.team_members SET access_scope = 'office_only' WHERE is_technician = false;

      DO $$ BEGIN
        CREATE TYPE core.permission_domain AS ENUM ('field', 'office', 'shared');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;

      ALTER TABLE core.permissions
        ADD COLUMN IF NOT EXISTS domain core.permission_domain NOT NULL DEFAULT 'shared';

      -- Field: confirmed real, load-bearing, currently-field-only usage
      -- (job-parts/material handling via inventory.*; incident reporting
      -- via safety.create, currently unenforced by any route but tagged
      -- honestly for when it is).
      UPDATE core.permissions SET domain = 'field'
      WHERE code = ANY(ARRAY[
        'inventory.create', 'inventory.read', 'inventory.update', 'inventory.delete', 'inventory.export',
        'safety.create'
      ]);

      -- Shared: confirmed real, currently-shipped legitimate need on BOTH
      -- sides for the SAME code (own-record self-service, or a role like
      -- Manager whose job genuinely spans both and needs this daily, not
      -- as a rare exception).
      UPDATE core.permissions SET domain = 'shared'
      WHERE code = ANY(ARRAY[
        'attendance.create', 'attendance.read',
        'overview.read', 'overview.export',
        'technician_reports.create', 'technician_reports.read',
        'work_orders.read', 'work_orders.update',
        'expense_claims.create', 'expense_claims.read',
        'leave.create', 'leave.read',
        'team_members.read',
        'time_tracking.create', 'time_tracking.read',
        'training.create', 'training.read',
        'kpi.read',
        'fleet.read',
        'maintenance.read',
        'safety.read',
        'assets.read',
        'projects.read'
      ]);

      -- Office: everything else -- back-office administration (finance,
      -- payroll, procurement, sales, settings, user_access, automation,
      -- portal, crm, documents), dispatch/scheduling-only actions
      -- (work_orders.create/.delete/.export, work_assignments.* --
      -- self-service technician access to their own assignments bypasses
      -- this permission entirely via an ownership check, see
      -- work-assignments.controller.ts), and managerial/review-only
      -- actions on otherwise-shared modules (technician_reports.update/
      -- .delete/.approve/.export -- Staff never holds these, only
      -- Owner/Admin/Manager do, confirmed live). Listed explicitly (not
      -- "everything left over") so the full set actually applied is
      -- auditable here, matching the field/shared lists above -- computed
      -- as core.permissions minus the field/shared arrays above, verified
      -- to total 131 before this migration was written.
      UPDATE core.permissions SET domain = 'office'
      WHERE code = ANY(ARRAY[
        'assets.create', 'assets.delete', 'assets.export', 'assets.update',
        'attendance.export', 'attendance.update',
        'automation.create', 'automation.delete', 'automation.read', 'automation.update',
        'crm.create', 'crm.delete', 'crm.export', 'crm.read', 'crm.update',
        'documents.create', 'documents.delete', 'documents.export', 'documents.read', 'documents.update',
        'expense_claims.approve', 'expense_claims.delete', 'expense_claims.export', 'expense_claims.update',
        'finance.approve', 'finance.create', 'finance.delete', 'finance.export', 'finance.read', 'finance.update',
        'fleet.create', 'fleet.delete', 'fleet.export', 'fleet.update',
        'kpi.create', 'kpi.delete', 'kpi.export', 'kpi.update',
        'leave.approve', 'leave.export', 'leave.update',
        'maintenance.create', 'maintenance.delete', 'maintenance.export', 'maintenance.update',
        'payroll.approve', 'payroll.create', 'payroll.delete', 'payroll.export', 'payroll.read', 'payroll.update',
        'portal.create', 'portal.delete', 'portal.export', 'portal.read', 'portal.update',
        'procurement.approve', 'procurement.create', 'procurement.delete', 'procurement.export', 'procurement.read', 'procurement.update',
        'projects.create', 'projects.delete', 'projects.export', 'projects.update',
        'safety.approve', 'safety.export', 'safety.update',
        'sales.approve', 'sales.create', 'sales.delete', 'sales.export', 'sales.read', 'sales.update',
        'settings.read', 'settings.update',
        'team_members.create', 'team_members.update',
        'technician_reports.approve', 'technician_reports.delete', 'technician_reports.export', 'technician_reports.update',
        'time_tracking.delete', 'time_tracking.export', 'time_tracking.update',
        'training.delete', 'training.export', 'training.update',
        'user_access.approve', 'user_access.create', 'user_access.delete', 'user_access.export', 'user_access.read', 'user_access.update',
        'work_assignments.create', 'work_assignments.delete', 'work_assignments.read', 'work_assignments.update',
        'work_orders.create', 'work_orders.delete', 'work_orders.export'
      ]);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE core.permissions DROP COLUMN IF EXISTS domain;
      DROP TYPE IF EXISTS core.permission_domain;
      ALTER TABLE hr.team_members DROP COLUMN IF EXISTS access_scope;
      DROP TYPE IF EXISTS hr.team_member_access_scope;
    `);
  }
}
