BEGIN;

DO $$
DECLARE
  v_user_id uuid := '00000000-0000-0000-0000-000000000000';  -- <-- เปลี่ยนตรงนี้
BEGIN

  -- ── ปิด trigger ที่กันลบ append-only logs ชั่วคราว ──
  ALTER TABLE hr.clock_attendance DISABLE TRIGGER ALL;
  ALTER TABLE hr.work_progress_updates DISABLE TRIGGER ALL;
  ALTER TABLE hr.leave_balance_adjustments DISABLE TRIGGER ALL;
  ALTER TABLE hr.compensation DISABLE TRIGGER ALL;
  ALTER TABLE hr.working_schedules DISABLE TRIGGER ALL;
  ALTER TABLE hr.company_holidays DISABLE TRIGGER ALL;
  ALTER TABLE hr.company_working_schedules DISABLE TRIGGER ALL;
  ALTER TABLE hr.company_working_schedule_days DISABLE TRIGGER ALL;
  ALTER TABLE hr.payroll_policy_settings DISABLE TRIGGER ALL;

  -- ── ลบข้อมูลของ user ──
  DELETE FROM hr.clock_attendance          WHERE user_id = v_user_id;
  DELETE FROM hr.attendance_records        WHERE employee_id = v_user_id;

  DELETE FROM hr.leave_balance_adjustments WHERE employee_id = v_user_id;
  DELETE FROM hr.leave_balances            WHERE employee_id = v_user_id;
  DELETE FROM hr.leave_requests            WHERE employee_id = v_user_id;

  DELETE FROM hr.compensation              WHERE employee_id = v_user_id;
  DELETE FROM hr.working_schedules         WHERE employee_id = v_user_id;

  DELETE FROM hr.payroll_line_items
    WHERE payroll_record_id IN (SELECT id FROM hr.payroll_records WHERE employee_id = v_user_id);
  DELETE FROM hr.payroll_calculation_snapshots
    WHERE payroll_record_id IN (SELECT id FROM hr.payroll_records WHERE employee_id = v_user_id);
  DELETE FROM hr.payroll_records           WHERE employee_id = v_user_id;

  DELETE FROM hr.work_progress_updates     WHERE user_id = v_user_id;
  DELETE FROM hr.work_sessions             WHERE user_id = v_user_id;
  DELETE FROM hr.work_assignments          WHERE user_id = v_user_id;

  DELETE FROM hr.expense_claim_items
    WHERE expense_claim_id IN (
      SELECT id FROM hr.expense_claims
      WHERE submitter_id = v_user_id OR created_by = v_user_id OR reviewed_by = v_user_id
    );
  DELETE FROM hr.expense_claims
    WHERE submitter_id = v_user_id OR created_by = v_user_id OR reviewed_by = v_user_id;

  UPDATE hr.certifications                 SET member_id = NULL WHERE member_id = v_user_id;
  UPDATE hr.training_participants          SET member_id = NULL WHERE member_id = v_user_id;
  UPDATE hr.training_records               SET trainer_id = NULL WHERE trainer_id = v_user_id;
  UPDATE hr.device_scans                   SET user_id = NULL WHERE user_id = v_user_id;

  DELETE FROM inventory.borrow_returns
    WHERE borrow_line_id IN (
      SELECT bl.id FROM inventory.borrow_lines bl
      JOIN inventory.borrow_records br ON br.id = bl.borrow_id
      WHERE br.borrower_id = v_user_id
    );
  DELETE FROM inventory.borrow_lines
    WHERE borrow_id IN (SELECT id FROM inventory.borrow_records WHERE borrower_id = v_user_id);
  DELETE FROM inventory.borrow_records     WHERE borrower_id = v_user_id;

  DELETE FROM assets.tool_checkouts        WHERE borrower_id = v_user_id OR issued_by_id = v_user_id;
  DELETE FROM operations.job_part_usages   WHERE user_id = v_user_id;

  DELETE FROM core.user_roles              WHERE user_id = v_user_id;
  DELETE FROM core.notification_preferences WHERE user_id = v_user_id;
  DELETE FROM core.notifications           WHERE user_id = v_user_id;
  DELETE FROM core.user_invites            WHERE accepted_user_id = v_user_id OR invited_by = v_user_id;
  DELETE FROM core.activity_log            WHERE actor_user_id = v_user_id;
  DELETE FROM core.audit_logs              WHERE actor_user_id = v_user_id;

  -- null out soft references
  UPDATE assets.assets                     SET assigned_to = NULL WHERE assigned_to = v_user_id;
  UPDATE assets.tool_maintenance           SET performed_by = NULL WHERE performed_by = v_user_id;
  UPDATE fleet.vehicles                    SET assigned_driver_id = NULL WHERE assigned_driver_id = v_user_id;
  UPDATE fleet.vehicle_logs                SET driver_id = NULL WHERE driver_id = v_user_id;
  UPDATE crm.clients                       SET assigned_to = NULL WHERE assigned_to = v_user_id;
  UPDATE projects.tasks                    SET assignee = NULL WHERE assignee = v_user_id;
  UPDATE performance.kpi_goals             SET assigned_to = NULL WHERE assigned_to = v_user_id;
  UPDATE operations.work_orders            SET assigned_to = NULL, requested_by = NULL
    WHERE assigned_to = v_user_id OR requested_by = v_user_id;
  UPDATE operations.maintenance_schedules  SET assigned_to = NULL WHERE assigned_to = v_user_id;
  UPDATE operations.qc_inspections         SET inspector = NULL WHERE inspector = v_user_id;
  UPDATE operations.safety_incidents       SET reported_by = NULL, closed_by = NULL
    WHERE reported_by = v_user_id OR closed_by = v_user_id;
  UPDATE operations.safety_corrective_actions SET assigned_to = NULL WHERE assigned_to = v_user_id;
  UPDATE operations.technician_reports     SET technician_id = NULL WHERE technician_id = v_user_id;
  UPDATE operations.job_parts              SET requested_by = NULL, issued_by = NULL
    WHERE requested_by = v_user_id OR issued_by = v_user_id;
  UPDATE inventory.warehouses              SET manager_id = NULL WHERE manager_id = v_user_id;
  UPDATE inventory.borrow_records          SET approved_by = NULL WHERE approved_by = v_user_id;
  UPDATE inventory.stock_ledger            SET performed_by = NULL WHERE performed_by = v_user_id;
  UPDATE inventory.requisitions            SET approved_by = NULL WHERE approved_by = v_user_id;
  UPDATE hr.work_assignments              SET assigned_by = NULL WHERE assigned_by = v_user_id;
  UPDATE hr.leave_requests                SET reviewed_by = NULL WHERE reviewed_by = v_user_id;
  UPDATE hr.payroll_records               SET approved_by = NULL, reviewed_by = NULL
    WHERE approved_by = v_user_id OR reviewed_by = v_user_id;
  UPDATE hr.payroll_periods               SET approved_by = NULL, reviewed_by = NULL
    WHERE approved_by = v_user_id OR reviewed_by = v_user_id;

  DELETE FROM core.users WHERE id = v_user_id;

  -- ── เปิด trigger กลับ ──
  ALTER TABLE hr.clock_attendance ENABLE TRIGGER ALL;
  ALTER TABLE hr.work_progress_updates ENABLE TRIGGER ALL;
  ALTER TABLE hr.leave_balance_adjustments ENABLE TRIGGER ALL;
  ALTER TABLE hr.compensation ENABLE TRIGGER ALL;
  ALTER TABLE hr.working_schedules ENABLE TRIGGER ALL;
  ALTER TABLE hr.company_holidays ENABLE TRIGGER ALL;
  ALTER TABLE hr.company_working_schedules ENABLE TRIGGER ALL;
  ALTER TABLE hr.company_working_schedule_days ENABLE TRIGGER ALL;
  ALTER TABLE hr.payroll_policy_settings ENABLE TRIGGER ALL;

  RAISE NOTICE 'Deleted user %', v_user_id;
END $$;

COMMIT;