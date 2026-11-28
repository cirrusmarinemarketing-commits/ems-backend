import 'dotenv/config';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { AttendanceStorageAuthorizationService } from './attendance-storage-authorization.service';

// claude_prompt.txt (v153 -- Table-Aware Attendance Storage Authorization &
// Concurrent Idempotency Test, Part E): AttendanceStorageAuthorizationService
// is fundamentally a set of raw SQL queries against hr.clock_attendance /
// hr.device_scans / hr.work_sessions / hr.work_assignments -- a fake
// DataSource would mean never actually exercising that SQL, so this follows
// the exact v152 established pattern: a real, disposable, uniquely-named
// scratch Postgres database, created and dropped here, never cirrus_db.
// PermissionsService is still a plain fake (its own query shape is not what
// this file tests -- it is a simple, already-covered dependency).
//
// A SECOND, separate scratch database (no hr.device_scans.photo_storage_key
// column at all) backs the one test that confirms the "migration not yet
// applied" graceful-degradation path -- that property genuinely cannot be
// exercised against a database that already has the column.

const connectionBase = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
};

const SCRATCH_DB = `cirrus_test_v153_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
const SCRATCH_DB_NO_PHOTO_COLUMN = `cirrus_test_v153np_${randomUUID().replace(/-/g, '').slice(0, 12)}`;

let dataSource: DataSource;
let dataSourceNoPhotoColumn: DataSource;

async function createScratchDatabase(name: string, schemaSql: string): Promise<DataSource> {
  const admin = new Client({ ...connectionBase, database: process.env.DB_DATABASE });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${name}"`);
  } finally {
    await admin.end();
  }

  const schema = new Client({ ...connectionBase, database: name });
  await schema.connect();
  try {
    await schema.query(schemaSql);
  } finally {
    await schema.end();
  }

  const ds = new DataSource({
    type: 'postgres',
    host: connectionBase.host,
    port: connectionBase.port,
    username: connectionBase.user,
    password: connectionBase.password,
    database: name,
    entities: [],
    synchronize: false,
  });
  await ds.initialize();
  return ds;
}

async function dropScratchDatabase(name: string, ds: DataSource | undefined): Promise<void> {
  try {
    await ds?.destroy();
  } catch {
    // ignored -- cleanup below must still run
  }
  const admin = new Client({ ...connectionBase, database: process.env.DB_DATABASE });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS "${name}"`);
  } finally {
    await admin.end();
  }
}

const FULL_SCHEMA = `
  CREATE SCHEMA hr;
  CREATE TABLE hr.clock_attendance (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    selfie_storage_key text
  );
  CREATE TABLE hr.device_scans (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid,
    photo_storage_key text
  );
  CREATE TABLE hr.work_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    work_order_id uuid,
    check_in_selfie_storage_key text,
    check_out_selfie_storage_key text
  );
  CREATE TABLE hr.work_assignments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    work_order_id uuid
  );
`;

const SCHEMA_WITHOUT_PHOTO_COLUMN = `
  CREATE SCHEMA hr;
  CREATE TABLE hr.clock_attendance (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    selfie_storage_key text
  );
  CREATE TABLE hr.device_scans (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid
    -- deliberately NO photo_storage_key column -- simulates the real,
    -- live cirrus_db today (v151's migration was created, never executed;
    -- reconfirmed fresh by this round, see PROGRESS_LOG.md v153 §9).
  );
  CREATE TABLE hr.work_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    work_order_id uuid,
    check_in_selfie_storage_key text,
    check_out_selfie_storage_key text
  );
  CREATE TABLE hr.work_assignments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    work_order_id uuid
  );
`;

before(async () => {
  dataSource = await createScratchDatabase(SCRATCH_DB, FULL_SCHEMA);
  dataSourceNoPhotoColumn = await createScratchDatabase(SCRATCH_DB_NO_PHOTO_COLUMN, SCHEMA_WITHOUT_PHOTO_COLUMN);
});

after(async () => {
  await dropScratchDatabase(SCRATCH_DB, dataSource);
  await dropScratchDatabase(SCRATCH_DB_NO_PHOTO_COLUMN, dataSourceNoPhotoColumn);
});

beforeEach(async () => {
  // Clean slate per test -- these tables have no FK to anything else, so a
  // plain TRUNCATE is sufficient and fast.
  await dataSource.query('TRUNCATE hr.clock_attendance, hr.device_scans, hr.work_sessions, hr.work_assignments');
});

function fakePermissionsService(codes: string[]) {
  return { getPermissionCodesForUser: async () => new Set(codes) } as never;
}

function makeService(permissionCodes: string[] = [], ds: DataSource = dataSource) {
  return new AttendanceStorageAuthorizationService(ds, fakePermissionsService(permissionCodes));
}

const KEY = `attendance/${randomUUID()}/2026-11-01/photo.jpg`;

// --- hr.clock_attendance --------------------------------------------------

test('clock_attendance: the owner can access their own photo', async () => {
  const owner = randomUUID();
  await dataSource.query('INSERT INTO hr.clock_attendance (user_id, selfie_storage_key) VALUES ($1, $2)', [owner, KEY]);
  const service = makeService([]);
  assert.equal(await service.isAuthorized(KEY, owner), true);
});

test('clock_attendance: a non-owner without attendance.update is denied', async () => {
  const owner = randomUUID();
  await dataSource.query('INSERT INTO hr.clock_attendance (user_id, selfie_storage_key) VALUES ($1, $2)', [owner, KEY]);
  const service = makeService([]);
  assert.equal(await service.isAuthorized(KEY, randomUUID()), false);
});

test('clock_attendance: a caller holding attendance.update can access another employee\'s Clock Attendance photo', async () => {
  const owner = randomUUID();
  await dataSource.query('INSERT INTO hr.clock_attendance (user_id, selfie_storage_key) VALUES ($1, $2)', [owner, KEY]);
  const service = makeService(['attendance.update']);
  assert.equal(await service.isAuthorized(KEY, randomUUID()), true);
});

test('clock_attendance: device_scans.read alone does not grant access (permission is source-table-specific)', async () => {
  const owner = randomUUID();
  await dataSource.query('INSERT INTO hr.clock_attendance (user_id, selfie_storage_key) VALUES ($1, $2)', [owner, KEY]);
  const service = makeService(['device_scans.read']);
  assert.equal(await service.isAuthorized(KEY, randomUUID()), false);
});

// --- hr.device_scans -------------------------------------------------------

test('device_scans: the owner can access their own App Attendance photo', async () => {
  const owner = randomUUID();
  await dataSource.query('INSERT INTO hr.device_scans (user_id, photo_storage_key) VALUES ($1, $2)', [owner, KEY]);
  const service = makeService([]);
  assert.equal(await service.isAuthorized(KEY, owner), true);
});

test('device_scans: Accountant (attendance.update, no device_scans.read) is denied access to another employee\'s App Attendance photo', async () => {
  // claude_prompt.txt v152's own discovered gap, now closed: the live
  // permission grant shows Accountant holds attendance.update but not
  // device_scans.read -- this must no longer be sufficient for a
  // device_scans-sourced photo.
  const owner = randomUUID();
  await dataSource.query('INSERT INTO hr.device_scans (user_id, photo_storage_key) VALUES ($1, $2)', [owner, KEY]);
  const service = makeService(['attendance.update']);
  assert.equal(await service.isAuthorized(KEY, randomUUID()), false);
});

test('device_scans: a caller holding device_scans.read can access another employee\'s App Attendance photo', async () => {
  const owner = randomUUID();
  await dataSource.query('INSERT INTO hr.device_scans (user_id, photo_storage_key) VALUES ($1, $2)', [owner, KEY]);
  const service = makeService(['device_scans.read']);
  assert.equal(await service.isAuthorized(KEY, randomUUID()), true);
});

test('device_scans: an unresolvable owner (NULL, e.g. the user was deleted) still denies self-access but device_scans.read still works', async () => {
  await dataSource.query('INSERT INTO hr.device_scans (user_id, photo_storage_key) VALUES ($1, $2)', [null, KEY]);
  const withoutPermission = makeService([]);
  assert.equal(await withoutPermission.isAuthorized(KEY, randomUUID()), false);
  const withPermission = makeService(['device_scans.read']);
  assert.equal(await withPermission.isAuthorized(KEY, randomUUID()), true);
});

test('device_scans: the pending migration not yet being applied degrades gracefully (no crash, simply "no match"), not a 500', async () => {
  // Uses the SECOND scratch database (no photo_storage_key column at all).
  const owner = randomUUID();
  const service = makeService([], dataSourceNoPhotoColumn);
  // No clock_attendance/work_sessions row either -- genuinely unknown key.
  assert.equal(await service.isAuthorized(KEY, owner), false);
});

// --- hr.work_sessions --------------------------------------------------

test('work_sessions: the owner can access their own check-in/check-out selfie', async () => {
  const owner = randomUUID();
  await dataSource.query(
    'INSERT INTO hr.work_sessions (user_id, work_order_id, check_in_selfie_storage_key) VALUES ($1, $2, $3)',
    [owner, randomUUID(), KEY],
  );
  const service = makeService([]);
  assert.equal(await service.isAuthorized(KEY, owner), true);
});

test('work_sessions: a caller holding work_orders.update can access another employee\'s session photo', async () => {
  const owner = randomUUID();
  await dataSource.query(
    'INSERT INTO hr.work_sessions (user_id, work_order_id, check_out_selfie_storage_key) VALUES ($1, $2, $3)',
    [owner, randomUUID(), KEY],
  );
  const service = makeService(['work_orders.update']);
  assert.equal(await service.isAuthorized(KEY, randomUUID()), true);
});

test('work_sessions: a teammate assigned to the SAME work order can access the photo, per WorkSessionController\'s own real exception', async () => {
  const owner = randomUUID();
  const teammate = randomUUID();
  const workOrderId = randomUUID();
  await dataSource.query(
    'INSERT INTO hr.work_sessions (user_id, work_order_id, check_in_selfie_storage_key) VALUES ($1, $2, $3)',
    [owner, workOrderId, KEY],
  );
  await dataSource.query('INSERT INTO hr.work_assignments (user_id, work_order_id) VALUES ($1, $2)', [teammate, workOrderId]);
  const service = makeService([]);
  assert.equal(await service.isAuthorized(KEY, teammate), true);
});

test('work_sessions: an unassigned, unprivileged caller is denied', async () => {
  const owner = randomUUID();
  const workOrderId = randomUUID();
  await dataSource.query(
    'INSERT INTO hr.work_sessions (user_id, work_order_id, check_in_selfie_storage_key) VALUES ($1, $2, $3)',
    [owner, workOrderId, KEY],
  );
  const service = makeService([]);
  assert.equal(await service.isAuthorized(KEY, randomUUID()), false);
});

test('work_sessions: being assigned to a DIFFERENT work order does not grant access', async () => {
  const owner = randomUUID();
  const otherTechnician = randomUUID();
  await dataSource.query(
    'INSERT INTO hr.work_sessions (user_id, work_order_id, check_in_selfie_storage_key) VALUES ($1, $2, $3)',
    [owner, randomUUID(), KEY],
  );
  await dataSource.query('INSERT INTO hr.work_assignments (user_id, work_order_id) VALUES ($1, $2)', [otherTechnician, randomUUID()]);
  const service = makeService([]);
  assert.equal(await service.isAuthorized(KEY, otherTechnician), false);
});

// --- Unknown key -----------------------------------------------------------

test('an unknown key (no table references it at all) is denied', async () => {
  const service = makeService(['attendance.update', 'device_scans.read', 'work_orders.update']);
  assert.equal(await service.isAuthorized(KEY, randomUUID()), false);
});

// --- Multiple references / ambiguity ---------------------------------------

test('multiple rows in the same table with the SAME owner are not treated as ambiguous', async () => {
  const owner = randomUUID();
  await dataSource.query('INSERT INTO hr.clock_attendance (user_id, selfie_storage_key) VALUES ($1, $2)', [owner, KEY]);
  await dataSource.query('INSERT INTO hr.clock_attendance (user_id, selfie_storage_key) VALUES ($1, $2)', [owner, KEY]);
  const service = makeService([]);
  assert.equal(await service.isAuthorized(KEY, owner), true);
});

test('multiple rows in the same table with DIFFERENT owners: ownership is unresolved -- neither owner gets self-access, but the elevated permission still works', async () => {
  const ownerA = randomUUID();
  const ownerB = randomUUID();
  await dataSource.query('INSERT INTO hr.clock_attendance (user_id, selfie_storage_key) VALUES ($1, $2)', [ownerA, KEY]);
  await dataSource.query('INSERT INTO hr.clock_attendance (user_id, selfie_storage_key) VALUES ($1, $2)', [ownerB, KEY]);
  const unprivileged = makeService([]);
  assert.equal(await unprivileged.isAuthorized(KEY, ownerA), false, 'ownerA must not be trusted when the table itself disagrees');
  assert.equal(await unprivileged.isAuthorized(KEY, ownerB), false, 'ownerB must not be trusted either');
  const elevated = makeService(['attendance.update']);
  assert.equal(await elevated.isAuthorized(KEY, randomUUID()), true, 'the elevated permission is independent of ownership resolution');
});

test('cross-table ambiguity: the same key referenced by two DIFFERENT tables with DIFFERENT owners is denied unconditionally, even to an owner of one of them', async () => {
  const clockOwner = randomUUID();
  const scanOwner = randomUUID();
  await dataSource.query('INSERT INTO hr.clock_attendance (user_id, selfie_storage_key) VALUES ($1, $2)', [clockOwner, KEY]);
  await dataSource.query('INSERT INTO hr.device_scans (user_id, photo_storage_key) VALUES ($1, $2)', [scanOwner, KEY]);
  // Even a caller holding EVERY relevant elevated permission must be
  // denied -- the ownership conflict itself is the failure, not a missing
  // permission (the deterministic least-privilege policy this service's
  // own file comment documents).
  const service = makeService(['attendance.update', 'device_scans.read']);
  assert.equal(await service.isAuthorized(KEY, clockOwner), false);
  assert.equal(await service.isAuthorized(KEY, scanOwner), false);
});

test('cross-table consistency: the same key referenced by two DIFFERENT tables with the SAME owner requires BOTH tables\' permissions for a non-owner (AND, not OR)', async () => {
  const owner = randomUUID();
  await dataSource.query('INSERT INTO hr.clock_attendance (user_id, selfie_storage_key) VALUES ($1, $2)', [owner, KEY]);
  await dataSource.query('INSERT INTO hr.device_scans (user_id, photo_storage_key) VALUES ($1, $2)', [owner, KEY]);

  const onlyOnePermission = makeService(['attendance.update']);
  assert.equal(await onlyOnePermission.isAuthorized(KEY, randomUUID()), false, 'attendance.update alone is not enough when device_scans also matches');

  const bothPermissions = makeService(['attendance.update', 'device_scans.read']);
  assert.equal(await bothPermissions.isAuthorized(KEY, randomUUID()), true);

  // The actual owner is unaffected by the cross-table AND -- their own
  // ownership match satisfies every matched table on its own.
  const noPermissions = makeService([]);
  assert.equal(await noPermissions.isAuthorized(KEY, owner), true);
});

// --- Missing physical file is not this service's concern -------------------

test('authorization succeeds based on the database record alone -- this service has no filesystem dependency at all (file-existence is StorageController/StorageService\'s own, separate concern)', async () => {
  const owner = randomUUID();
  await dataSource.query('INSERT INTO hr.clock_attendance (user_id, selfie_storage_key) VALUES ($1, $2)', [owner, KEY]);
  const service = makeService([]);
  // No filesystem, no StorageProvider, no disk path was ever touched to
  // reach this result -- authorized purely from the DB row.
  assert.equal(await service.isAuthorized(KEY, owner), true);
});
