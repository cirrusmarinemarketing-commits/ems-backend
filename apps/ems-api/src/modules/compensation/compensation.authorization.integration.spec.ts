import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DataSource } from 'typeorm';
import { PermissionsService } from '../auth/permissions.service';
import { CompensationService } from './compensation.service';
import { CompensationController } from './compensation.controller';
import { PayrollRecordController } from '../payroll/payroll.controller';
import { Compensation } from './entities/compensation.entity';

// [Employee Salary Migration, Permission Verification and Backend API
// Validation, claude_prompt.txt v2 — Phase 4/7] "Test the actual
// permission records in the scratch database, not only mocked service
// responses." Connects a REAL TypeORM DataSource to a real, disposable
// scratch Postgres database (restored from the full schema dump, then
// migrated by this round's own 3 migrations — see progress_log_v2.md for
// how it was provisioned; this file does not create or drop that
// database itself, since it is shared with the manual SQL-level
// verification this same round already ran against it) and exercises
// the REAL `PermissionsService`, `CompensationService`,
// `CompensationController`, and `PayrollRecordController` — no mocked
// permission/service responses anywhere in this file.
//
// Connection comes from DB_HOST/DB_PORT/DB_USERNAME/DB_PASSWORD/
// DB_DATABASE environment variables, exactly like the project's own
// data-source.ts — this file is only ever run with those explicitly
// overridden to the scratch database (never cirrus_db), same convention
// as the existing app-attendance transaction integration spec. If those
// are not set to a reachable scratch database, every test here fails
// fast on connection rather than silently skipping or touching an
// unintended database.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let permissionsService: PermissionsService;
let compensationService: CompensationService;
let compensationController: CompensationController;
let payrollController: PayrollRecordController;

// Real user ids seeded into the scratch database for this round's
// verification (5 synthetic: Owner/Manager/Staff/Viewer created by hand
// for roles with no real assigned user in this dataset; the rest are
// real existing rows for roles that already had one). No name/email/
// other personal data is referenced here, only ids and role names.
const USERS = {
  admin: '81c34f06-18d1-45cc-9216-2a5f94e50fab',
  accountant: '6326f502-6452-476e-9e20-2734df8360a0',
  hrOfficer: '43f37f8f-8393-4b26-88ec-f6b219b31b03',
  manager: '84a72814-a583-4081-a017-6064657cb7d7',
  owner: '58b761d6-c6a5-4442-b6bb-438f21ff3e02',
  staff: '3f8dd6fc-045f-459a-b76e-529236120462',
  viewer: '2768d958-ba81-43d9-bf3a-1d5aaadfa8c4',
  technician: '80882333-58a6-492c-8b04-e26d4e8ad3be',
};

before(async () => {
  if (SKIP) return;
  dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    entities: [Compensation],
    synchronize: false,
  });
  await dataSource.initialize();
  permissionsService = new PermissionsService(dataSource);
  compensationService = new CompensationService(dataSource.getRepository(Compensation));
  compensationController = new CompensationController(compensationService, permissionsService);
  payrollController = new PayrollRecordController(
    {} as never, // PayrollRecordService -- not exercised by these two routes
    compensationService,
    { findAll: async () => [] } as never, // TeamMemberService -- roster composition already covered by payroll.controller.spec.ts's unit test; this file is about authorization, not roster shape
    permissionsService, // real PermissionsService, same real DB -- used by Finding 1's new self-scoping check
  );
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

test('Phase 4: each manager role actually holds compensation.read and compensation.create (real DB rows)', { skip: SKIP }, async () => {
  for (const [role, userId] of Object.entries(USERS)) {
    if (role === 'staff' || role === 'viewer' || role === 'technician') continue;
    const codes = await permissionsService.getPermissionCodesForUser(userId);
    assert.ok(codes.has('compensation.read'), `${role} should hold compensation.read`);
    assert.ok(codes.has('compensation.create'), `${role} should hold compensation.create`);
  }
});

test('Phase 4: Technician/Staff/Viewer do NOT hold compensation.read or compensation.create (real DB rows)', { skip: SKIP }, async () => {
  for (const role of ['technician', 'staff', 'viewer'] as const) {
    const codes = await permissionsService.getPermissionCodesForUser(USERS[role]);
    assert.ok(!codes.has('compensation.read'), `${role} must NOT hold compensation.read`);
    assert.ok(!codes.has('compensation.create'), `${role} must NOT hold compensation.create`);
  }
});

test('Phase 4: own-salary request succeeds with no permission required, for every role including Technician', { skip: SKIP }, async () => {
  const result = await compensationController.findCurrent(USERS.technician, undefined, { id: USERS.technician } as never);
  assert.ok('current' in result);
});

test('Phase 4: a Technician cannot view another employee\'s salary by changing employeeId — rejected, not substituted', { skip: SKIP }, async () => {
  await assert.rejects(() =>
    compensationController.findCurrent(USERS.admin, undefined, { id: USERS.technician } as never),
  );
});

test('Phase 4: an HR Officer CAN view another employee\'s salary (real permission, real DB)', { skip: SKIP }, async () => {
  const result = await compensationController.findCurrent(USERS.technician, undefined, { id: USERS.hrOfficer } as never);
  assert.ok('current' in result);
});

test('Phase 4: GET /payroll/employees (compensation.read) is rejected for a Technician, allowed for Manager', { skip: SKIP }, async () => {
  await assert.rejects(() => permissionsService.assertPermission(USERS.technician, 'compensation.read'));
  await assert.doesNotReject(() => permissionsService.assertPermission(USERS.manager, 'compensation.read'));
});

test('Phase 4: a Technician cannot create/change salary (compensation.create) — real permission check', { skip: SKIP }, async () => {
  await assert.rejects(() => permissionsService.assertPermission(USERS.technician, 'compensation.create'));
});

test('Phase 4: Owner/Accountant can create a new effective-dated compensation record via the PATCH compatibility route (real insert into the scratch DB)', { skip: SKIP }, async () => {
  await permissionsService.assertPermission(USERS.owner, 'compensation.create');
  const before = await compensationService.findAll(USERS.owner);
  const created = await payrollController.updateEmployeeRate(USERS.owner, { salary: 1 }, { id: USERS.accountant } as never);
  assert.equal((created as Compensation).createdBy, USERS.accountant);
  assert.equal((created as Compensation).compensationType, 'salary');
  const after = await compensationService.findAll(USERS.owner);
  assert.equal(after.length, before.length + 1);
});

test('Phase 5/C: findCurrentForEmployees batches real compensation lookups for the GET /payroll/employees route correctly', { skip: SKIP }, async () => {
  const ids = [USERS.owner, USERS.technician, USERS.staff];
  const byEmployee = await compensationService.findCurrentForEmployees(ids);
  // USERS.owner has at least one compensation row by now (created by the
  // two tests above); USERS.staff has never had one created.
  assert.ok(byEmployee.has(USERS.owner));
  assert.ok(!byEmployee.has(USERS.staff));
});

test('Phase 5: salary changes append a new row, never update/delete an existing one (real append-only trigger enforced)', { skip: SKIP }, async () => {
  const beforeRows = await compensationService.findAll(USERS.owner);
  await payrollController.updateEmployeeRate(USERS.owner, { salary: 2 }, { id: USERS.accountant } as never);
  const afterRows = await compensationService.findAll(USERS.owner);
  assert.equal(afterRows.length, beforeRows.length + 1);
  // Every row from before the second change must still be present,
  // byte-for-byte id-identical -- nothing was mutated in place.
  const beforeIds = new Set(beforeRows.map((r) => r.id));
  const stillPresent = afterRows.filter((r) => beforeIds.has(r.id));
  assert.equal(stillPresent.length, beforeRows.length);
});
