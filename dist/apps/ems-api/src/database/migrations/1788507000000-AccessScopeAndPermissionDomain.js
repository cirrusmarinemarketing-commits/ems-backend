"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccessScopeAndPermissionDomain1788507000000 = void 0;
class AccessScopeAndPermissionDomain1788507000000 {
    constructor() {
        this.name = 'AccessScopeAndPermissionDomain1788507000000';
    }
    async up(queryRunner) {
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
    async down(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE core.permissions DROP COLUMN IF EXISTS domain;
      DROP TYPE IF EXISTS core.permission_domain;
      ALTER TABLE hr.team_members DROP COLUMN IF EXISTS access_scope;
      DROP TYPE IF EXISTS hr.team_member_access_scope;
    `);
    }
}
exports.AccessScopeAndPermissionDomain1788507000000 = AccessScopeAndPermissionDomain1788507000000;
