## 2026-12-26 09:24:43 (Asia/Bangkok, UTC+7)

# Separate the Admin account from Owen's employee record

## Owner decisions used
- Split into 2 accounts: "admin" stays a pure system account (role Admin, no employee record); a new employee account "owen" (department IT, role IT Support).
- Move only Owen's personal HR data to "owen"; what admin did in the system stays on admin.
- The new account is created by the migration, without a password (the owner sets it in EMS User Access).
- Admin may no longer check itself in to a Work Order.
- Admin may still appear everywhere in the system (nothing is hidden).

## Findings (schema_dump_71, read only)
- "admin" (core.users "Owen") held system role Admin AND core.employees (code 260831, full_time, active, salary 16000) plus personal HR rows: hr.compensation 1, hr.attendance_records 1, hr.clock_attendance 1, hr.device_scans 172, hr.attendance_photo_uploads 26.
- Actor history on admin (kept): stock_ledger actor 59, requisitions requested 32 / reviewed 34, returns, sales, quotations, clients, suppliers, roles, etc.
- DB rule (trigger validate_user_role_department): a user with a department cannot hold a system role, so the employee account must be a separate user.
- Code: `isTechnicianOrAdmin` let Admin check in to Work Orders as if it were a technician.

## Changes (complete list)
1. NEW `apps/ems-api/src/database/migrations/1796222000000-SplitAdminFromEmployee.ts` (not run on cirrus_db). up(): checks "admin" exists and has an employee row, "owen" does not exist, department "IT" and its role "IT Support" exist; creates core.users (same name/profile, department IT; company from trigger), core.user_accounts (username owen, password_hash NULL, active, access_scope copied from admin), core.user_profiles (names/phone/address/nickname copied; email stays on admin because it is unique), core.user_roles (IT Support, assigned_by admin); moves user ids on core.employees, hr.compensation, hr.attendance_records, hr.clock_attendance, hr.device_scans, hr.attendance_photo_uploads. The append-only triggers of hr.compensation and hr.clock_attendance are disabled only around their UPDATE and re-enabled. down(): moves those rows back and deletes owen (fails if anything else points at owen by then).
2. EDITED `apps/ems-api/src/modules/work-sessions/work-sessions.controller.ts` (5 lines): for a Work Order check-in, after the existing caller check, the person checked in (targetUserId) must hold role Technician (existing `PermissionsService.isTechnician`), else 403 "Only a Technician can be checked in to a Work Order".
3. NEW this report. No commit.
Correction made during the work: I first added a duplicate `isTechnician` to permissions.service.ts (it already existed); removed again, that file is unchanged versus git.

## Verified (run by me)
- `npx tsc --noEmit`: no errors. permissions.service.spec 15/15, work-sessions controller scope spec 4/4.
- Scratch DB restored from schema_dump_71 WITH its data (psql), dropped afterwards:
  - up(): owen created (IT, IT Support only, no password, active, hybrid); all 6 personal HR tables moved (counts identical: 1/1/1/1/172/26), employee code and salary unchanged; admin keeps role Admin and its 59 ledger actor rows / 32 requisitions; append-only triggers active again (UPDATE rejected).
  - A second up() refuses; down() restores admin's counts exactly and removes owen; up() again works.
  - Controller with the real PermissionsService on that data: admin checking itself in → 403; admin checking in a Technician → allowed; Technician self → allowed.

## Not verified / to know
- Not run on cirrus_db; it may differ from the 08:59 dump.
- After running: set owen's password in EMS User Access before logging in. The fingerprint device keeps sending code 260831, which now resolves to owen.
- Old attendance photo files stay at storage path attendance/<admin id>/...; whether the owen account itself may open those old photos depends on the storage authorization check (not tested).
- The new check-in rule only accepts role name "Technician"; a user who has only "Lead Technician" could already not self-check-in before, but now also cannot be checked in by admin (before: allowed).
- core.users.name of admin stays "Owen"; not renamed.
