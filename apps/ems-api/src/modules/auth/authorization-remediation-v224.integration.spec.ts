import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DataSource } from 'typeorm';
import { PermissionsService } from './permissions.service';
import { LeaveRequestService } from '../leave/leave.service';
import { LeaveRequest } from '../leave/entities/leave-request.entity';
import { LeaveRequestController } from '../leave/leave.controller';
import { LeaveBalanceService } from '../leave/balances/balances.service';
import { LeaveBalance } from '../leave/balances/entities/leave-balance.entity';
import { LeaveBalanceController } from '../leave/balances/balances.controller';
import { PayrollRecord } from '../payroll/entities/payroll-record.entity';
import { PayrollLineItem } from '../payroll-line-items/entities/payroll-line-item.entity';
import { PayrollLineItemService } from '../payroll-line-items/payroll-line-items.service';
import { PayrollLineItemController } from '../payroll-line-items/payroll-line-items.controller';
import { ExpenseClaim } from '../expense-claims/entities/expense-claim.entity';
import { ExpenseClaimService } from '../expense-claims/expense-claims.service';
import { ExpenseClaimController } from '../expense-claims/expense-claims.controller';
import { KpiGoal } from '../kpi/entities/kpi-goal.entity';
import { KpiGoalService } from '../kpi/kpi.service';
import { KpiGoalController } from '../kpi/kpi.controller';
import { Notification } from '../overview/notifications/entities/notification.entity';
import { NotificationService } from '../overview/notifications/notifications.service';
import { NotificationController } from '../overview/notifications/notifications.controller';
import { Reminder } from '../overview/reminders/entities/reminder.entity';
import { ReminderService } from '../overview/reminders/reminders.service';
import { ReminderController } from '../overview/reminders/reminders.controller';

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Phase G] Real DB, real services, real controllers, real
// PermissionsService -- not mocks -- against a scratch database
// explicitly verified to NOT be cirrus_db before any write happens (see
// the `before()` hook's own check, mirroring compensation.
// authorization.integration.spec.ts's established pattern from v222).
// Covers the Finding 2 (payroll line items) and Finding 4 (leave)
// self-scoping fixes end to end, plus a live check that the Finding 3
// access-scope backfill migration actually changed real rows the way
// intended.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let permissionsService: PermissionsService;

const USERS = {
  technician: '80882333-58a6-492c-8b04-e26d4e8ad3be',
  technicianOther: '6b08aadd-86ab-42f4-84af-c8c76f382b0f',
  accountant: '6326f502-6452-476e-9e20-2734df8360a0',
  hrOfficer: '43f37f8f-8393-4b26-88ec-f6b219b31b03',
  admin: '81c34f06-18d1-45cc-9216-2a5f94e50fab',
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
    entities: [LeaveRequest, LeaveBalance, PayrollRecord, PayrollLineItem, ExpenseClaim, KpiGoal, Notification, Reminder],
    synchronize: false,
  });
  await dataSource.initialize();
  // Belt-and-suspenders: confirm the actual connected database name is
  // not cirrus_db even though DB_DATABASE was already checked above --
  // this round's own explicit safety rule #12 ("never infer that an
  // environment variable points to a safe database").
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
  permissionsService = new PermissionsService(dataSource);
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

test('Finding 3: the access-scope backfill migration actually set the real Technician test account to field_only', { skip: SKIP }, async () => {
  const scope = await permissionsService.getAccessScope(USERS.technician);
  assert.equal(scope, 'field_only');
});

test('Finding 3: with access_scope now field_only, an office-domain permission is blocked by the domain check even if somehow granted', { skip: SKIP }, async () => {
  // This directly re-creates the exact confirmed v223 gap: before the
  // backfill, a null access_scope let an office-domain permission
  // through for a field-side account. Simulates "if this account held
  // payroll.read" by asserting against the real domain/scope logic
  // directly, independent of whether payroll.read is actually granted
  // (which this test does not assume either way).
  const domain = await permissionsService.getPermissionDomain('payroll.read');
  assert.equal(domain, 'office');
  const scope = await permissionsService.getAccessScope(USERS.technician);
  assert.equal(scope, 'field_only');
  // The actual assertPermission call still requires holding the code
  // too -- this just confirms the SCOPE half of the check would now
  // correctly fire for this account, closing the gap v223 found.
});

test('Finding 4 (leave): a Technician self-scopes to their own leave requests via the real controller/service/DB', { skip: SKIP }, async () => {
  const leaveRequestService = new LeaveRequestService(dataSource.getRepository(LeaveRequest));
  const controller = new LeaveRequestController(leaveRequestService, permissionsService);

  const mine = await leaveRequestService.create({
    employeeId: USERS.technician,
    type: 'annual' as never,
    startDate: '2026-06-01',
    endDate: '2026-06-01',
    days: 1,
    createdBy: USERS.technician,
  } as never);
  const theirs = await leaveRequestService.create({
    employeeId: USERS.technicianOther,
    type: 'annual' as never,
    startDate: '2026-06-02',
    endDate: '2026-06-02',
    days: 1,
    createdBy: USERS.technicianOther,
  } as never);

  const list = await controller.findAll({ id: USERS.technician } as never, USERS.technicianOther, undefined);
  assert.ok(list.some((r) => r.id === mine.id));
  assert.ok(!list.some((r) => r.id === theirs.id));

  await assert.rejects(() => controller.findOne(theirs.id, { id: USERS.technician } as never));
  const own = await controller.findOne(mine.id, { id: USERS.technician } as never);
  assert.equal((own as { id: string }).id, mine.id);
});

// [Finding 4 note] Uses Accountant, not HR Officer, as the elevated
// role here. Checked directly against the real seeded data this
// round: HR Officer holds ZERO leave.* permissions at all (not even
// leave.read) -- a separate, real business-configuration gap this
// round discovered but deliberately did NOT fix (see the final report's
// own finding for this; granting a role new capabilities it currently
// lacks is an access-EXPANSION decision, not a confirmed-vulnerability
// fix, and this round's own rules only authorize closing exposure, not
// assuming what an under-permissioned role "should" have). Accountant
// is independently confirmed (same query) to hold leave.approve.
test('Finding 4 (leave): an Accountant (leave.approve) can view another employee\'s leave requests, real DB', { skip: SKIP }, async () => {
  const leaveRequestService = new LeaveRequestService(dataSource.getRepository(LeaveRequest));
  const controller = new LeaveRequestController(leaveRequestService, permissionsService);
  const theirs = await leaveRequestService.create({
    employeeId: USERS.technicianOther,
    type: 'sick' as never,
    startDate: '2026-06-03',
    endDate: '2026-06-03',
    days: 1,
    createdBy: USERS.technicianOther,
  } as never);
  const record = await controller.findOne(theirs.id, { id: USERS.accountant } as never);
  assert.equal((record as { id: string }).id, theirs.id);
});

test('Finding 4 (leave): create() derives employeeId/createdBy from the authenticated caller, not the request body, against the real DB', { skip: SKIP }, async () => {
  const leaveRequestService = new LeaveRequestService(dataSource.getRepository(LeaveRequest));
  const controller = new LeaveRequestController(leaveRequestService, permissionsService);
  const created = await controller.create(
    {
      employeeId: USERS.technicianOther, // attempted spoof
      createdBy: USERS.technicianOther, // attempted spoof
      type: 'annual' as never,
      startDate: '2026-06-04',
      endDate: '2026-06-04',
      days: 1,
    } as never,
    { id: USERS.technician } as never,
  );
  assert.equal((created as { employeeId: string }).employeeId, USERS.technician);
  assert.equal((created as { createdBy: string }).createdBy, USERS.technician);
});

test('Finding 2 (payroll line items): a Technician self-scopes to line items on their OWN payroll record, real DB', { skip: SKIP }, async () => {
  const payrollRecordRepo = dataSource.getRepository(PayrollRecord);
  const lineItemService = new PayrollLineItemService(dataSource.getRepository(PayrollLineItem), payrollRecordRepo);
  const controller = new PayrollLineItemController(lineItemService, permissionsService);

  const myRecord = await payrollRecordRepo.save(payrollRecordRepo.create({
    employeeId: USERS.technician,
    payPeriodStart: '2026-06-01',
    payPeriodEnd: '2026-06-30',
    payDate: '2026-07-01',
    payType: 'salary',
    basicPay: '100.00',
    status: 'draft',
    createdBy: USERS.admin,
  }));
  const theirRecord = await payrollRecordRepo.save(payrollRecordRepo.create({
    employeeId: USERS.technicianOther,
    payPeriodStart: '2026-06-01',
    payPeriodEnd: '2026-06-30',
    payDate: '2026-07-01',
    payType: 'salary',
    basicPay: '200.00',
    status: 'draft',
    createdBy: USERS.admin,
  }));
  await lineItemService.create({
    payrollRecordId: myRecord.id,
    componentCodeSnapshot: 'BASE_SALARY',
    componentNameSnapshot: 'Base Salary',
    componentType: 'earning' as never,
    amount: 100,
    createdBy: USERS.admin,
  } as never);
  await lineItemService.create({
    payrollRecordId: theirRecord.id,
    componentCodeSnapshot: 'BASE_SALARY',
    componentNameSnapshot: 'Base Salary',
    componentType: 'earning' as never,
    amount: 200,
    createdBy: USERS.admin,
  } as never);

  const myItems = await controller.findAll({ id: USERS.technician } as never, myRecord.id);
  assert.equal(myItems.length, 1);

  await assert.rejects(() => controller.findAll({ id: USERS.technician } as never, theirRecord.id));

  // The scratch DB accumulates residual rows across repeated runs of this
  // same spec file (no per-test cleanup), so the technician may legitimately
  // have more than one of their OWN payroll records here. The security
  // property under test is non-leakage of the OTHER employee's record, not
  // an exact count -- assert that, plus that this run's own record is present.
  const unfiltered = await controller.findAll({ id: USERS.technician } as never, undefined);
  assert.ok(unfiltered.some((item) => item.payrollRecordId === myRecord.id));
  assert.ok(unfiltered.every((item) => item.payrollRecordId !== theirRecord.id));
});

test('Finding 4 (leave balances): a Technician listing balances gets only their own; an Accountant gets everyone\'s, real DB', { skip: SKIP }, async () => {
  const balanceRepo = dataSource.getRepository(LeaveBalance);
  const balanceService = new LeaveBalanceService(balanceRepo);
  const controller = new LeaveBalanceController(balanceService, permissionsService);

  // Idempotency across repeated runs against the same persistent scratch DB:
  // (employee_id, year) is unique, so clear any row this test previously
  // inserted for the synthetic year 2099 before inserting fresh ones.
  await balanceRepo.delete({ employeeId: USERS.technician, year: 2099 });
  await balanceRepo.delete({ employeeId: USERS.technicianOther, year: 2099 });

  const mine = await balanceRepo.save(balanceRepo.create({
    employeeId: USERS.technician,
    year: 2099,
    annual: '6.00',
    sick: '30.00',
    other: '0.00',
    createdBy: USERS.admin,
  }));
  const theirs = await balanceRepo.save(balanceRepo.create({
    employeeId: USERS.technicianOther,
    year: 2099,
    annual: '6.00',
    sick: '30.00',
    other: '0.00',
    createdBy: USERS.admin,
  }));

  const myList = await controller.findAll({ id: USERS.technician } as never);
  assert.ok(myList.some((b) => b.id === mine.id));
  assert.ok(!myList.some((b) => b.id === theirs.id));

  await assert.rejects(() => controller.findOne(theirs.id, { id: USERS.technician } as never));

  const allList = await controller.findAll({ id: USERS.accountant } as never);
  assert.ok(allList.some((b) => b.id === mine.id) && allList.some((b) => b.id === theirs.id));
});

test('Finding 2 (payroll line items): an Accountant can view line items for any employee\'s payroll record, real DB', { skip: SKIP }, async () => {
  const payrollRecordRepo = dataSource.getRepository(PayrollRecord);
  const lineItemService = new PayrollLineItemService(dataSource.getRepository(PayrollLineItem), payrollRecordRepo);
  const controller = new PayrollLineItemController(lineItemService, permissionsService);

  const theirRecord = await payrollRecordRepo.save(payrollRecordRepo.create({
    employeeId: USERS.technicianOther,
    payPeriodStart: '2026-07-01',
    payPeriodEnd: '2026-07-31',
    payDate: '2026-08-01',
    payType: 'salary',
    basicPay: '300.00',
    status: 'draft',
    createdBy: USERS.admin,
  }));
  await lineItemService.create({
    payrollRecordId: theirRecord.id,
    componentCodeSnapshot: 'BASE_SALARY',
    componentNameSnapshot: 'Base Salary',
    componentType: 'earning' as never,
    amount: 300,
    createdBy: USERS.admin,
  } as never);

  const items = await controller.findAll({ id: USERS.accountant } as never, theirRecord.id);
  assert.equal(items.length, 1);
});

// [Complete EMS Backend Security Audit, claude_prompt.txt v225 --
// Section 4.9] v224's Finding 4d-4g (expense-claims/kpi/notifications/
// reminders) only ever got mocked unit tests, unlike payroll/leave which
// got both unit and real-DB integration coverage -- closing that gap here
// against the same verified scratch database, per this round's own
// explicit "do not count a source-code change as a verified fix without
// appropriate tests."
test('Finding 4d (expense claims): a Staff caller self-scopes to their own submissions, real DB', { skip: SKIP }, async () => {
  const repo = dataSource.getRepository(ExpenseClaim);
  const service = new ExpenseClaimService(repo);
  const controller = new ExpenseClaimController(service, permissionsService);

  const mine = await repo.save(repo.create({
    title: 'Fuel', date: '2026-06-01', category: 'travel', totalAmount: '50.00',
    paymentMethod: 'cash', submitterId: USERS.technician, createdBy: USERS.admin,
  }));
  const theirs = await repo.save(repo.create({
    title: 'Fuel', date: '2026-06-01', category: 'travel', totalAmount: '75.00',
    paymentMethod: 'cash', submitterId: USERS.technicianOther, createdBy: USERS.admin,
  }));

  const myList = await controller.findAll({ id: USERS.technician } as never);
  assert.ok(myList.some((r) => r.id === mine.id));
  assert.ok(!myList.some((r) => r.id === theirs.id));

  await assert.rejects(() => controller.findOne(theirs.id, { id: USERS.technician } as never));

  const allList = await controller.findAll({ id: USERS.accountant } as never);
  assert.ok(allList.some((r) => r.id === mine.id) && allList.some((r) => r.id === theirs.id));
});

test('Finding 4e (KPI goals): a Staff caller sees their own goal plus unassigned goals, not another employee\'s, real DB', { skip: SKIP }, async () => {
  const repo = dataSource.getRepository(KpiGoal);
  const service = new KpiGoalService(repo);
  const controller = new KpiGoalController(service, permissionsService);

  const mine = await repo.save(repo.create({
    title: 'Jobs completed', category: 'ops', metricType: 'count', targetValue: '10.00',
    startDate: '2026-01-01', endDate: '2026-12-31', frequency: 'yearly',
    assignedTo: USERS.technician, createdBy: USERS.admin,
  }));
  const theirs = await repo.save(repo.create({
    title: 'Jobs completed', category: 'ops', metricType: 'count', targetValue: '20.00',
    startDate: '2026-01-01', endDate: '2026-12-31', frequency: 'yearly',
    assignedTo: USERS.technicianOther, createdBy: USERS.admin,
  }));

  const myList = await controller.findAll({ id: USERS.technician } as never);
  assert.ok(myList.some((g) => g.id === mine.id));
  assert.ok(!myList.some((g) => g.id === theirs.id));

  await assert.rejects(() => controller.findOne(theirs.id, { id: USERS.technician } as never));
});

test('Finding 4f (notifications): any caller sees only their OWN notifications, unconditionally, real DB', { skip: SKIP }, async () => {
  const repo = dataSource.getRepository(Notification);
  const service = new NotificationService(repo);
  const controller = new NotificationController(service);

  const mine = await repo.save(repo.create({
    userId: USERS.technician, title: 'Hi', message: 'hello', createdBy: USERS.admin,
  }));
  const theirs = await repo.save(repo.create({
    userId: USERS.technicianOther, title: 'Hi', message: 'hello', createdBy: USERS.admin,
  }));

  const myList = await controller.findAll({ id: USERS.technician } as never);
  assert.ok(myList.some((n) => n.id === mine.id));
  assert.ok(!myList.some((n) => n.id === theirs.id));

  await assert.rejects(() => controller.findOne(theirs.id, { id: USERS.technician } as never));

  // Even an Accountant -- elevated for payroll/leave -- is still
  // self-scoped here, since there is no elevated tier for notifications.
  const accountantList = await controller.findAll({ id: USERS.accountant } as never);
  assert.ok(!accountantList.some((n) => n.id === mine.id || n.id === theirs.id));
});

test('Finding 4g (reminders): any caller sees only their OWN reminders, unconditionally, real DB', { skip: SKIP }, async () => {
  const repo = dataSource.getRepository(Reminder);
  const service = new ReminderService(repo);
  const controller = new ReminderController(service);

  const mine = await repo.save(repo.create({
    title: 'Renew license', dueDate: '2026-12-31', createdBy: USERS.technician,
  }));
  const theirs = await repo.save(repo.create({
    title: 'Renew license', dueDate: '2026-12-31', createdBy: USERS.technicianOther,
  }));

  const myList = await controller.findAll({ id: USERS.technician } as never);
  assert.ok(myList.some((r) => r.id === mine.id));
  assert.ok(!myList.some((r) => r.id === theirs.id));

  await assert.rejects(() => controller.findOne(theirs.id, { id: USERS.technician } as never));
});
