// Stage 3 of merging hr.team_members into core.users (per claude_prompt.txt
// / PROGRESS_LOG.md v17-v20). Makes team_members.id equal users.id for
// every person who has a login, and moves the 38 foreign keys that
// reference hr.team_members(id) onto core.users(id) -- the same values,
// just a different formal parent, since the ids now converge. Nothing is
// dropped from hr.team_members; it stays a table (a later stage decides
// whether it becomes a view).
//
// Live-DB facts gathered before writing this file (full detail in
// PROGRESS_LOG.md v21):
//   - 19 hr.team_members rows have user_id IS NOT NULL (have a login).
//   - All 19 of those have id <> user_id (none already match).
//   - No team_member's user_id equals a DIFFERENT team_member's id (no
//     collision risk when repointing -- confirmed by a live SELECT).
//   - pg_constraint shows exactly 38 foreign keys into hr.team_members(id)
//     today, matching the v17 audit and this file's hardcoded list below.
//   - Item 2's catalog + code search for a team-member/employee id column
//     with no foreign key to hr.team_members found none (two near-matches,
//     inventory.borrow_records.borrower_id and
//     inventory.requisitions.requested_by, both already have their own FK
//     -- to core.users(id), not hr.team_members(id) -- so they're outside
//     this migration's scope, not an oversight).
//
// Relies on this repo's default migrationsTransactionMode ('all' --
// data-source.ts sets no override), the same way every other migration
// here does: `npm run migration:run` wraps the whole run (this one file)
// in a single transaction, so the RAISE EXCEPTION safety checks below
// abort the entire migration, not just the statement that raised.
import { MigrationInterface, QueryRunner } from 'typeorm';

// The 38 foreign keys into hr.team_members(id), read from pg_constraint
// (not from migration file names) immediately before writing this file.
// [constraintName, schema, table, column, onDelete] -- onUpdate is
// NO ACTION and none are deferrable for all 38, confirmed live, so those
// two are fixed below rather than carried per-row.
const FOREIGN_KEYS: [string, string, string, string, string][] = [
  ['fk_assets_assigned_to', 'assets', 'assets', 'assigned_to', 'SET NULL'],
  ['fk_tool_checkouts_borrower', 'assets', 'tool_checkouts', 'borrower_id', 'RESTRICT'],
  ['fk_tool_maintenance_performed_by', 'assets', 'tool_maintenance', 'performed_by', 'SET NULL'],
  ['fk_crm_clients_assigned_to', 'crm', 'clients', 'assigned_to', 'SET NULL'],
  ['fk_vehicle_logs_driver', 'fleet', 'vehicle_logs', 'driver_id', 'SET NULL'],
  ['vehicles_assigned_driver_id_fkey', 'fleet', 'vehicles', 'assigned_driver_id', 'SET NULL'],
  ['attendance_records_employee_id_fkey', 'hr', 'attendance_records', 'employee_id', 'NO ACTION'],
  ['certifications_member_id_fkey', 'hr', 'certifications', 'member_id', 'SET NULL'],
  ['clock_attendance_employee_id_fkey', 'hr', 'clock_attendance', 'employee_id', 'NO ACTION'],
  ['compensation_employee_id_fkey', 'hr', 'compensation', 'employee_id', 'CASCADE'],
  ['device_scans_team_member_id_fkey', 'hr', 'device_scans', 'team_member_id', 'SET NULL'],
  ['device_user_map_team_member_id_fkey', 'hr', 'device_user_map', 'team_member_id', 'SET NULL'],
  ['expense_claims_submitter_id_fkey', 'hr', 'expense_claims', 'submitter_id', 'SET NULL'],
  ['leave_balance_adjustments_employee_id_fkey', 'hr', 'leave_balance_adjustments', 'employee_id', 'NO ACTION'],
  ['leave_balances_employee_id_fkey', 'hr', 'leave_balances', 'employee_id', 'CASCADE'],
  ['leave_requests_employee_id_fkey', 'hr', 'leave_requests', 'employee_id', 'SET NULL'],
  ['payroll_records_employee_id_fkey', 'hr', 'payroll_records', 'employee_id', 'NO ACTION'],
  ['training_participants_member_id_fkey', 'hr', 'training_participants', 'member_id', 'SET NULL'],
  ['training_records_trainer_id_fkey', 'hr', 'training_records', 'trainer_id', 'SET NULL'],
  ['work_assignments_team_member_id_fkey', 'hr', 'work_assignments', 'team_member_id', 'CASCADE'],
  ['work_progress_updates_team_member_id_fkey', 'hr', 'work_progress_updates', 'team_member_id', 'NO ACTION'],
  ['work_sessions_team_member_id_fkey', 'hr', 'work_sessions', 'team_member_id', 'NO ACTION'],
  ['working_schedules_employee_id_fkey', 'hr', 'working_schedules', 'employee_id', 'CASCADE'],
  ['stock_movements_performed_by_team_member_id_fkey', 'inventory', 'stock_ledger', 'performed_by_team_member_id', 'SET NULL'],
  ['fk_inventory_warehouses_manager', 'inventory', 'warehouses', 'manager_id', 'SET NULL'],
  ['job_part_usages_team_member_id_fkey', 'operations', 'job_part_usages', 'team_member_id', 'RESTRICT'],
  ['job_parts_issued_by_team_member_id_fkey', 'operations', 'job_parts', 'issued_by_team_member_id', 'SET NULL'],
  ['fk_job_parts_requested_by', 'operations', 'job_parts', 'requested_by', 'SET NULL'],
  ['fk_maintenance_schedules_assigned_to', 'operations', 'maintenance_schedules', 'assigned_to', 'SET NULL'],
  ['fk_qc_inspections_inspector', 'operations', 'qc_inspections', 'inspector', 'RESTRICT'],
  ['fk_safety_corrective_actions_assigned_to', 'operations', 'safety_corrective_actions', 'assigned_to', 'RESTRICT'],
  ['fk_safety_incidents_closed_by', 'operations', 'safety_incidents', 'closed_by', 'SET NULL'],
  ['fk_safety_incidents_reported_by', 'operations', 'safety_incidents', 'reported_by', 'RESTRICT'],
  ['fk_technician_reports_technician', 'operations', 'technician_reports', 'technician_id', 'SET NULL'],
  ['fk_work_orders_assigned_to', 'operations', 'work_orders', 'assigned_to', 'SET NULL'],
  ['fk_work_orders_requested_by', 'operations', 'work_orders', 'requested_by', 'SET NULL'],
  ['fk_kpi_goals_assigned_to', 'performance', 'kpi_goals', 'assigned_to', 'SET NULL'],
  ['fk_tasks_assignee', 'projects', 'tasks', 'assignee', 'SET NULL'],
];

export class CoreUsersMergeStage3RepointForeignKeys1788516000000 implements MigrationInterface {
  name = 'CoreUsersMergeStage3RepointForeignKeys1788516000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // (a) Safety checks -- abort the whole migration (via the runner's
    // transaction) if either fails.
    await queryRunner.query(`
      DO $$
      DECLARE
        fk_count int;
        bad_count int;
      BEGIN
        SELECT count(*) INTO fk_count
        FROM pg_constraint con
        JOIN pg_class reftbl ON reftbl.oid = con.confrelid
        JOIN pg_namespace refns ON refns.oid = reftbl.relnamespace
        WHERE con.contype = 'f' AND refns.nspname = 'hr' AND reftbl.relname = 'team_members';
        IF fk_count != 38 THEN
          RAISE EXCEPTION 'Stage 3 safety check failed: expected exactly 38 foreign keys into hr.team_members(id), found %. Aborting -- the hardcoded FOREIGN_KEYS list in this migration no longer matches the live schema.', fk_count;
        END IF;

        SELECT count(*) INTO bad_count
        FROM hr.team_members tm1
        JOIN hr.team_members tm2 ON tm2.id = tm1.user_id AND tm2.id <> tm1.id
        WHERE tm1.user_id IS NOT NULL;
        IF bad_count > 0 THEN
          RAISE EXCEPTION 'Stage 3 safety check failed: % hr.team_members row(s) have a user_id equal to a DIFFERENT team member''s id. Aborting -- repointing would collide.', bad_count;
        END IF;
      END $$;
    `);

    // (b) Insert any no-login person Stage 2 missed (added after Stage 2
    // ran) -- same mapping as 1788515000000, restricted to ids not
    // already in core.users.
    await queryRunner.query(`
      INSERT INTO core.users (id, external_subject, name, email, phone, avatar_url, is_active, can_login, created_at, updated_at)
      SELECT
        tm.id, NULL, tm.name, tm.email, tm.phone, tm.avatar,
        (tm.status = 'active'::hr.active_status), false, tm.created_at, tm.updated_at
      FROM hr.team_members tm
      WHERE tm.user_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM core.users u WHERE u.id = tm.id);
    `);

    // (c) Drop the 38 foreign keys, explicit statements, from the live
    // pg_constraint catalog (FOREIGN_KEYS above), not file names.
    for (const [constraintName, schema, table] of FOREIGN_KEYS) {
      await queryRunner.query(`ALTER TABLE ${schema}.${table} DROP CONSTRAINT ${constraintName};`);
    }

    // (d) Repoint every one of the 38 referencing columns from the old
    // team_members.id to user_id, for every linked (user_id IS NOT NULL)
    // row whose id <> user_id -- done while hr.team_members still has its
    // original id, then hr.team_members.id itself is set last. Safe as a
    // single UPDATE per column (not a row-by-row loop): the safety check
    // above already proved no new id value collides with another row's
    // current id.
    //
    // Each table's own USER triggers (never the FK constraints -- already
    // dropped in (c)) are disabled for the duration of its UPDATE(s).
    // Found necessary by actually running this migration in item 5's
    // throwaway-database test: several of these 38 tables are append-only
    // (hr.compensation, hr.clock_attendance, hr.leave_balance_adjustments,
    // hr.work_progress_updates, hr.working_schedules, inventory.stock_ledger,
    // operations.job_part_usages all reject ANY UPDATE unconditionally),
    // and others carry a conditional guard a bare id-repoint can still
    // trip depending on data (hr.payroll_records' finalization guard;
    // operations.job_parts' session-report-lock guard -- not its status-
    // transition guard, which only fires when status itself changes, which
    // this update never does). Disabling every user trigger on each
    // touched table for just its own UPDATE(s) is the uniform fix,
    // including for any such guard not individually named here.
    const tablesByKey = new Map<string, { schema: string; table: string; columns: string[] }>();
    for (const [, schema, table, column] of FOREIGN_KEYS) {
      const key = `${schema}.${table}`;
      if (!tablesByKey.has(key)) tablesByKey.set(key, { schema, table, columns: [] });
      tablesByKey.get(key)!.columns.push(column);
    }
    for (const { schema, table, columns } of tablesByKey.values()) {
      await queryRunner.query(`ALTER TABLE ${schema}.${table} DISABLE TRIGGER USER;`);
      for (const column of columns) {
        await queryRunner.query(`
          UPDATE ${schema}.${table} t
          SET ${column} = tm.user_id
          FROM hr.team_members tm
          WHERE t.${column} = tm.id AND tm.user_id IS NOT NULL AND tm.id <> tm.user_id;
        `);
      }
      await queryRunner.query(`ALTER TABLE ${schema}.${table} ENABLE TRIGGER USER;`);
    }
    await queryRunner.query(`
      UPDATE hr.team_members SET id = user_id WHERE user_id IS NOT NULL AND id <> user_id;
    `);

    // (e) Re-create the 38 foreign keys, same names and actions, now
    // against core.users(id). Not NOT VALID -- validated immediately.
    for (const [constraintName, schema, table, column, onDelete] of FOREIGN_KEYS) {
      await queryRunner.query(`
        ALTER TABLE ${schema}.${table}
        ADD CONSTRAINT ${constraintName} FOREIGN KEY (${column}) REFERENCES core.users(id)
        ON DELETE ${onDelete} ON UPDATE NO ACTION;
      `);
    }
  }

  public async down(): Promise<void> {
    throw new Error(
      'Stage 3 (CoreUsersMergeStage3RepointForeignKeys) is not reversible by a migration -- ' +
        'the old hr.team_members ids it overwrites are gone. Restore the database from a backup taken before this migration ran.',
    );
  }
}
