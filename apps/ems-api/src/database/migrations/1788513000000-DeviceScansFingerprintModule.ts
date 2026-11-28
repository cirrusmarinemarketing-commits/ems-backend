// Migration for claude_prompt.txt ("New module in ems-backend: fingerprint
// device scans (HIP CMi681S) with attendance windows"). Adds three new,
// standalone hr tables for the device-scan-review feature plus its own
// core.permissions codes -- does NOT touch hr.clock_attendance,
// hr.working_schedules, hr.attendance_records, or any existing table
// (the task's own "Not to change" section).
//
// New module 'device_scans' (not a reuse of the existing 'attendance'
// module) because core.permissions has a UNIQUE (module_id, action) index
// -- 'attendance' already holds a 'read' row (attendance.read) and an
// 'update' row (attendance.update), so a second permission of either
// action under that same module is impossible. Matches
// 1788499000000-WorkAssignmentsPermissionModule.ts /
// 1788512000000-InventorySysPermissionCodes.ts's own precedent: one new
// module per genuinely distinct resource.
//
// Two codes, both granted ONLY to Admin/Manager/Owner (same grantee set as
// attendance.update's confirmed live grantees) -- there is no self-service
// tier for this data at all (unlike attendance.read/.update's "everyone
// reads their own, only the elevated tier reads everyone's" split), so
// "elevated-only" here means restricting the GRANT, not splitting the
// check into two permission codes the way AttendanceRecordController does.
// `device_scans.read` gates the three GET endpoints; `device_scans.update`
// gates the three mutating ones (PATCH attendance-windows, PUT/DELETE
// device-user-map). domain = 'office': an administrative/back-office
// review function, not field crew work, matching purchase_receipts'
// own domain choice.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class DeviceScansFingerprintModule1788513000000 implements MigrationInterface {
  name = 'DeviceScansFingerprintModule1788513000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE hr.attendance_windows (
        id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code            text NOT NULL,
        kind            varchar NOT NULL,
        from_time       time NOT NULL,
        until_time      time NOT NULL,
        reference_time  time,
        grace_minutes   integer DEFAULT 0,
        sort_order      integer NOT NULL,
        created_at      timestamptz NOT NULL DEFAULT now(),
        updated_at      timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_attendance_windows_kind CHECK (kind IN ('in', 'lunch', 'out')),
        CONSTRAINT chk_attendance_windows_time_order CHECK (from_time < until_time)
      );
      CREATE UNIQUE INDEX idx_attendance_windows_code ON hr.attendance_windows (code);
      CREATE TRIGGER trg_attendance_windows_set_updated_at BEFORE UPDATE ON hr.attendance_windows
        FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

      -- Seed, per claude_prompt.txt §2.1. Everything here is configurable
      -- later via PATCH /attendance-windows -- this is a starting point,
      -- not a hardcoded assumption anywhere in the module's own code.
      INSERT INTO hr.attendance_windows (code, kind, from_time, until_time, reference_time, grace_minutes, sort_order) VALUES
        ('morning_in',   'in',    '02:00', '12:00', '08:00', 0, 1),
        ('lunch_out',    'lunch', '12:00', '12:30', NULL,    NULL, 2),
        ('afternoon_in', 'in',    '12:30', '13:30', '13:00', 0, 3),
        ('leave',        'out',   '16:30', '23:00', '17:00', 0, 4);

      CREATE TABLE hr.device_user_map (
        id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        device_user_code  bigint NOT NULL,
        team_member_id    uuid REFERENCES hr.team_members(id) ON DELETE SET NULL,
        created_at        timestamptz NOT NULL DEFAULT now(),
        updated_at        timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX idx_device_user_map_code ON hr.device_user_map (device_user_code);
      CREATE TRIGGER trg_device_user_map_set_updated_at BEFORE UPDATE ON hr.device_user_map
        FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

      -- Append-only in spirit (only ever created/read by this module, like
      -- hr.clock_attendance) but NOT given a hard append-only trigger the
      -- way hr.clock_attendance/hr.working_schedules are: rule 3/5
      -- recomputation (claude_prompt.txt §3.3, §3.5) and
      -- recalculateWorkDateRange() both legitimately UPDATE counted/
      -- not_counted_reason/late_minutes/early_leave_minutes/flag on
      -- existing rows -- an append-only trigger here would reject the
      -- module's own required behavior, not just malicious edits.
      CREATE TABLE hr.device_scans (
        id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        device_id               text NOT NULL,
        machine_no              integer NOT NULL,
        device_user_code        bigint NOT NULL,
        team_member_id          uuid REFERENCES hr.team_members(id) ON DELETE SET NULL,
        scanned_at              timestamptz NOT NULL,
        received_at             timestamptz NOT NULL,
        work_date               date NOT NULL,
        window_code             text,
        counted                 boolean NOT NULL,
        not_counted_reason      text,
        flag                    text,
        late_minutes            integer,
        early_leave_minutes     integer,
        created_at              timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_device_scans_not_counted_reason CHECK (not_counted_reason IN ('duplicate_in_window', 'outside_window')),
        CONSTRAINT chk_device_scans_flag CHECK (flag IN ('first_scan_not_in_entry_window'))
      );
      CREATE UNIQUE INDEX idx_device_scans_dedup ON hr.device_scans (device_id, device_user_code, scanned_at);
      CREATE INDEX idx_device_scans_work_date ON hr.device_scans (work_date);
      CREATE INDEX idx_device_scans_user_work_date ON hr.device_scans (device_user_code, work_date);
      CREATE INDEX idx_device_scans_team_member ON hr.device_scans (team_member_id);
    `);

    await queryRunner.query(`
      INSERT INTO core.modules (id, code, name, description, sort_order)
      SELECT gen_random_uuid(), 'device_scans', 'Device Scans',
             'Fingerprint device (HIP CMi681S) scan feed review -- attendance windows, device/team-member mapping, raw scan log',
             (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM core.modules)
      WHERE NOT EXISTS (SELECT 1 FROM core.modules WHERE code = 'device_scans');

      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, a.action::core.permission_action,
             'device_scans.' || a.action,
             initcap(a.action) || ' — Device Scans',
             'office'::core.permission_domain
      FROM core.modules m
      CROSS JOIN (VALUES ('read'), ('update')) AS a(action)
      WHERE m.code = 'device_scans'
      ON CONFLICT (code) DO NOTHING;

      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Admin', 'Manager', 'Owner')
        AND p.code IN ('device_scans.read', 'device_scans.update')
      ON CONFLICT DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Deleting the 'device_scans' module cascades to its permissions
    // (core.permissions.module_id ON DELETE CASCADE) and from there to
    // core.role_permissions (also ON DELETE CASCADE) -- same precedent as
    // 1788512000000-InventorySysPermissionCodes.ts's own down().
    await queryRunner.query(`DELETE FROM core.modules WHERE code = 'device_scans';`);
    await queryRunner.query(`
      DROP TABLE IF EXISTS hr.device_scans;
      DROP TABLE IF EXISTS hr.device_user_map;
      DROP TABLE IF EXISTS hr.attendance_windows;
    `);
  }
}
