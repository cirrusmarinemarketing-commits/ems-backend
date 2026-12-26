import { MigrationInterface, QueryRunner } from 'typeorm';

// The "admin" account (system role Admin) was also Owen's employee record. This splits them:
// - a new user "owen" (department IT, role IT Support, no password yet -- set it in EMS User Access)
//   gets the personal HR data: core.employees row (employee code, salary), hr.compensation,
//   hr.attendance_records, hr.clock_attendance, hr.device_scans, hr.attendance_photo_uploads;
// - "admin" keeps its Admin role, profile and everything it did in the system (created_by,
//   reviewed_by, stock ledger actor, ...), and is no longer an employee.
// hr.compensation and hr.clock_attendance are append-only; their mutation triggers are paused only
// for this owner re-assignment (no amount, date or event is changed).
// Old attendance photo files stay at their storage path (attendance/<admin id>/...); only user_id moves.
export class SplitAdminFromEmployee1796222000000 implements MigrationInterface {
  name = 'SplitAdminFromEmployee1796222000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DO $$
DECLARE
    v_admin uuid;
    v_owen  uuid;
    v_dept  uuid;
    v_role  uuid;
BEGIN
    SELECT user_id INTO v_admin FROM core.user_accounts WHERE lower(username) = 'admin';
    IF v_admin IS NULL THEN
        RAISE EXCEPTION 'Account "admin" not found';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM core.employees WHERE user_id = v_admin) THEN
        RAISE EXCEPTION 'Account "admin" has no employee record; nothing to split';
    END IF;
    IF EXISTS (SELECT 1 FROM core.user_accounts WHERE lower(username) = 'owen') THEN
        RAISE EXCEPTION 'Username "owen" already exists';
    END IF;

    SELECT id INTO v_dept FROM core.departments WHERE name = 'IT';
    IF v_dept IS NULL THEN
        RAISE EXCEPTION 'Department "IT" not found';
    END IF;
    SELECT id INTO v_role FROM core.roles WHERE name = 'IT Support' AND department_id = v_dept;
    IF v_role IS NULL THEN
        RAISE EXCEPTION 'Role "IT Support" of department IT not found';
    END IF;

    -- company_id is set from the department by trg_users_sync_company.
    INSERT INTO core.users (name, profile, department_id, company_id)
    SELECT u.name, u.profile, v_dept, u.company_id FROM core.users u WHERE u.id = v_admin
    RETURNING id INTO v_owen;

    INSERT INTO core.user_accounts (user_id, username, password_hash, is_active, access_scope)
    SELECT v_owen, 'owen', NULL, true, a.access_scope FROM core.user_accounts a WHERE a.user_id = v_admin;

    -- Same name / contact details; email is unique, so it stays on admin.
    INSERT INTO core.user_profiles (user_id, first_name, last_name, phone, address, city, country, nickname)
    SELECT v_owen, p.first_name, p.last_name, p.phone, p.address, p.city, p.country, p.nickname
    FROM core.user_profiles p WHERE p.user_id = v_admin;

    INSERT INTO core.user_roles (user_id, role_id, assigned_by) VALUES (v_owen, v_role, v_admin);

    UPDATE core.employees SET user_id = v_owen WHERE user_id = v_admin;

    ALTER TABLE hr.compensation DISABLE TRIGGER trg_compensation_append_only;
    UPDATE hr.compensation SET employee_id = v_owen WHERE employee_id = v_admin;
    ALTER TABLE hr.compensation ENABLE TRIGGER trg_compensation_append_only;

    UPDATE hr.attendance_records SET employee_id = v_owen WHERE employee_id = v_admin;

    ALTER TABLE hr.clock_attendance DISABLE TRIGGER trg_clock_attendance_append_only;
    UPDATE hr.clock_attendance SET user_id = v_owen WHERE user_id = v_admin;
    ALTER TABLE hr.clock_attendance ENABLE TRIGGER trg_clock_attendance_append_only;

    UPDATE hr.device_scans SET user_id = v_owen WHERE user_id = v_admin;
    UPDATE hr.attendance_photo_uploads SET user_id = v_owen WHERE user_id = v_admin;
END $$;
`);
  }

  // Moves the same tables back to admin and removes "owen". Fails if anything else now points at
  // the owen user (for example a record it created after this migration).
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DO $$
DECLARE
    v_admin uuid;
    v_owen  uuid;
BEGIN
    SELECT user_id INTO v_admin FROM core.user_accounts WHERE lower(username) = 'admin';
    SELECT user_id INTO v_owen FROM core.user_accounts WHERE lower(username) = 'owen';
    IF v_admin IS NULL OR v_owen IS NULL THEN
        RAISE EXCEPTION 'Accounts "admin" and "owen" must both exist to revert';
    END IF;

    UPDATE hr.attendance_photo_uploads SET user_id = v_admin WHERE user_id = v_owen;
    UPDATE hr.device_scans SET user_id = v_admin WHERE user_id = v_owen;

    ALTER TABLE hr.clock_attendance DISABLE TRIGGER trg_clock_attendance_append_only;
    UPDATE hr.clock_attendance SET user_id = v_admin WHERE user_id = v_owen;
    ALTER TABLE hr.clock_attendance ENABLE TRIGGER trg_clock_attendance_append_only;

    UPDATE hr.attendance_records SET employee_id = v_admin WHERE employee_id = v_owen;

    ALTER TABLE hr.compensation DISABLE TRIGGER trg_compensation_append_only;
    UPDATE hr.compensation SET employee_id = v_admin WHERE employee_id = v_owen;
    ALTER TABLE hr.compensation ENABLE TRIGGER trg_compensation_append_only;

    UPDATE core.employees SET user_id = v_admin WHERE user_id = v_owen;

    DELETE FROM core.user_roles WHERE user_id = v_owen;
    DELETE FROM core.user_profiles WHERE user_id = v_owen;
    DELETE FROM core.user_accounts WHERE user_id = v_owen;
    DELETE FROM core.users WHERE id = v_owen;
END $$;
`);
  }
}
