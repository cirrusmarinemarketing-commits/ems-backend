import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';
import { Logger } from '@nestjs/common';
import { DeviceReceiverService } from './device-receiver.service';
import { DeviceScansService } from './device-scans.service';

// claude_prompt.txt's own "Checks" §2: no NestJS DI container, no real
// Postgres -- in-memory fake repositories standing in for
// @InjectRepository(...)/DataSource.transaction, matching this repo's one
// existing test convention (node:test, plain fixtures, no mocking
// library) while still exercising DeviceScansService's and
// DeviceReceiverService's REAL code, just constructed directly rather than
// through Nest's DI container (this repo has no Test.createTestingModule
// precedent to follow).

function matches(row: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (v instanceof Date) return (row[k] as Date).getTime() === v.getTime();
    return row[k] === v;
  });
}

class FakeRepo<T extends { id?: string }> {
  rows: T[] = [];
  private seq = 0;

  create(partial: Partial<T>): T {
    return { ...partial } as T;
  }

  async save(entity: T): Promise<T> {
    if (!entity.id) entity.id = `fake-${++this.seq}`;
    const idx = this.rows.findIndex((r) => r.id === entity.id);
    if (idx >= 0) this.rows[idx] = entity;
    else this.rows.push(entity);
    return entity;
  }

  async findOne(opts: { where: Record<string, unknown> }): Promise<T | null> {
    return this.rows.find((r) => matches(r as Record<string, unknown>, opts.where)) ?? null;
  }

  async find(opts?: { where?: Record<string, unknown> }): Promise<T[]> {
    if (!opts?.where) return [...this.rows];
    return this.rows.filter((r) => matches(r as Record<string, unknown>, opts.where!));
  }

  async update(id: string, patch: Partial<T>): Promise<void> {
    const row = this.rows.find((r) => r.id === id);
    if (row) Object.assign(row, patch);
  }

  async remove(entity: T): Promise<T> {
    this.rows = this.rows.filter((r) => r.id !== entity.id);
    return entity;
  }
}

// Simulates hr.device_scans' real UNIQUE (device_id, device_user_code,
// scanned_at) index, and provides a hook to simulate a genuine store
// failure (e.g. a DB outage) on demand.
class FakeDeviceScanRepo extends FakeRepo<any> {
  failNextSave = false;
  // claude_prompt.txt (Phase 1.3) test requirement #4: direct call counters
  // so a rejection test can assert create()/save() were never invoked at
  // all, not just infer it from an empty rows[] (which an unrelated bug
  // could also produce for the wrong reason).
  createCallCount = 0;
  saveCallCount = 0;

  create(partial: Record<string, unknown>): any {
    this.createCallCount++;
    return super.create(partial);
  }

  async save(entity: any): Promise<any> {
    this.saveCallCount++;
    if (this.failNextSave) {
      this.failNextSave = false;
      throw new Error('simulated store failure');
    }
    const dup = this.rows.find(
      (r) =>
        r.id !== entity.id &&
        r.deviceId === entity.deviceId &&
        r.deviceUserCode === entity.deviceUserCode &&
        r.scannedAt.getTime() === entity.scannedAt.getTime(),
    );
    if (dup) {
      const err: any = new Error('duplicate key value violates unique constraint "idx_device_scans_dedup"');
      err.code = '23505';
      throw err;
    }
    return super.save(entity);
  }
}

const SEED_WINDOWS = [
  { id: 'w1', code: 'morning_in', kind: 'in', fromTime: '02:00', untilTime: '12:00', referenceTime: '08:00', graceMinutes: 0, sortOrder: 1 },
  { id: 'w2', code: 'lunch_out', kind: 'lunch', fromTime: '12:00', untilTime: '12:30', referenceTime: null, graceMinutes: 0, sortOrder: 2 },
  { id: 'w3', code: 'afternoon_in', kind: 'in', fromTime: '12:30', untilTime: '13:30', referenceTime: '13:00', graceMinutes: 0, sortOrder: 3 },
  { id: 'w4', code: 'leave', kind: 'out', fromTime: '16:30', untilTime: '23:00', referenceTime: '17:00', graceMinutes: 0, sortOrder: 4 },
];

function buildService() {
  const windowRepo = new FakeRepo<any>();
  windowRepo.rows = SEED_WINDOWS.map((w) => ({ ...w }));
  // [Retire device_user_map] Still stands in for the TeamMember repository
  // -- device-user-map's own three admin endpoints (unchanged this round,
  // per claude_prompt.txt Phase 1 §2.D) still read/write it. Not used by
  // processIncomingScan any more; see employeesByCode below for that.
  const teamMemberRepo = new FakeRepo<any>();
  const scanRepo = new FakeDeviceScanRepo();
  // claude_prompt.txt (Phase 1 -- Attendance Identity Refactoring):
  // processIncomingScan now resolves a fingerprint scan's device_user_code
  // against core.employees.employee_code, via one raw manager.query(...)
  // call (DeviceScansService.matchUserIdByEmployeeCode) -- there is no
  // TypeORM entity for core.employees in this codebase to fake with a
  // FakeRepo the way AttendanceWindow/DeviceScan are. Faked here as a
  // plain employee_code -> { userId, isActive } map; each test seeds it
  // directly. An empty map (the default) reproduces "no employee row has
  // this code," i.e. an unmatched scan -- exactly the behavior the
  // pre-existing tests below already relied on before this change (they
  // never seeded a match either).
  //
  // claude_prompt.txt (Phase 1.2 -- Reject Inactive Users): the real query
  // now also selects u.is_active (an INNER JOIN to core.users), so the fake
  // must too -- a bare employee_code -> userId map could no longer
  // distinguish "no match" from "matched, but inactive," which is exactly
  // the distinction this round's own fix depends on.
  const employeesByCode = new Map<number, { userId: string; isActive: boolean }>();
  const fakeDataSource: any = {
    transaction: async (cb: (manager: any) => Promise<any>) =>
      cb({
        withRepository: (repo: any) => repo,
        query: async (sql: string, params: unknown[]) => {
          if (sql.includes('core.employees')) {
            const match = employeesByCode.get(params[0] as number);
            return match ? [{ user_id: match.userId, is_active: match.isActive }] : [];
          }
          throw new Error(`fake manager.query: unrecognized SQL: ${sql}`);
        },
      }),
  };
  const service = new DeviceScansService(windowRepo as any, scanRepo as any, teamMemberRepo as any, fakeDataSource);
  return { service, scanRepo, teamMemberRepo, windowRepo, employeesByCode };
}

function fakeConfig(values: Record<string, string>) {
  return { get: (key: string) => values[key] } as any;
}

const MESSAGE_A_LENGTH = 17;
const MESSAGE_C_LENGTH = 16;
const MESSAGE_C_BYTES = Buffer.from([
  0x55, 0xaa, 0x01, 0x40, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x40, 0x01,
]);
const MESSAGE_A_BYTES = Buffer.from([
  0x55, 0xaa, 0x00, 0xa9, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xa8, 0x01, 0x00,
]);
const SAMPLE_1_HEX =
  '33991001000000003400000001000000060110300000001000000000dffa0300eaa7573501008d13de01a8c0363831313831313131360000000000000000000000000000';

function readExactlyOrClose(socket: net.Socket, length: number, timeoutMs = 2000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`timeout waiting for ${length} bytes (got ${buf.length})`));
    }, timeoutMs);
    const onData = (chunk: Buffer) => {
      buf = Buffer.concat([buf, chunk]);
      if (buf.length >= length) {
        cleanup();
        resolve(buf.subarray(0, length));
      }
    };
    const onClose = () => {
      cleanup();
      resolve(buf);
    };
    function cleanup() {
      clearTimeout(timer);
      socket.removeListener('data', onData);
      socket.removeListener('close', onClose);
    }
    socket.on('data', onData);
    socket.on('close', onClose);
  });
}

function connect(port: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    socket.once('connect', () => resolve(socket));
    socket.once('error', reject);
  });
}

test('fake device: handshake, store, duplicate resend, still gets message C', async () => {
  // claude_prompt.txt (Phase 1.3 -- Reject Unmatched Fingerprint Scans
  // Before Persistence): this test used to exercise the UNMATCHED path
  // (no employeesByCode seed) to prove the general handshake/store/dedup
  // flow -- that is no longer possible, since an unmatched code is now
  // rejected before it ever reaches scanRepo.create()/save(). Seeding a
  // matched, active user is what makes storage (and therefore dedup)
  // reachable at all now; the handshake/resend/dedup assertions below are
  // otherwise unchanged.
  const { service, scanRepo, employeesByCode } = buildService();
  const matchedUserId = 'c0ffee00-0000-4000-8000-000000000003';
  employeesByCode.set(260831, { userId: matchedUserId, isActive: true });
  const rawLog = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'device-scans-')), 'raw.log');
  const receiver = new DeviceReceiverService(fakeConfig({ DEVICE_ALLOWED_IPS: '127.0.0.1', DEVICE_RAW_LOG: rawLog }), service);
  const server = receiver.start(17005, '127.0.0.1');

  try {
    // First delivery.
    const socket1 = await connect(17005);
    const a1 = await readExactlyOrClose(socket1, MESSAGE_A_LENGTH);
    assert.deepEqual(a1, MESSAGE_A_BYTES);
    socket1.write(Buffer.from(SAMPLE_1_HEX, 'hex'));
    const c1 = await readExactlyOrClose(socket1, MESSAGE_C_LENGTH);
    assert.deepEqual(c1, MESSAGE_C_BYTES);
    socket1.destroy();

    assert.equal(scanRepo.rows.length, 1);
    assert.equal(scanRepo.rows[0].deviceUserCode, '260831');
    assert.equal(scanRepo.rows[0].counted, true);
    assert.equal(scanRepo.rows[0].teamMemberId, matchedUserId, 'an active match must store that employee\'s core.users.id');

    // Exact resend -- same connection sequence, identical message B.
    const socket2 = await connect(17005);
    const a2 = await readExactlyOrClose(socket2, MESSAGE_A_LENGTH);
    assert.deepEqual(a2, MESSAGE_A_BYTES);
    socket2.write(Buffer.from(SAMPLE_1_HEX, 'hex'));
    const c2 = await readExactlyOrClose(socket2, MESSAGE_C_LENGTH);
    assert.deepEqual(c2, MESSAGE_C_BYTES);
    socket2.destroy();

    assert.equal(scanRepo.rows.length, 1, 'resend must not create a second row');

    const rawLines = fs.readFileSync(rawLog, 'utf8').trim().split('\n');
    assert.equal(rawLines.length, 2);
    assert.equal(JSON.parse(rawLines[0]).valid, true);
  } finally {
    server.close();
  }
});

test('a connection from a disallowed address gets nothing', async () => {
  const { service } = buildService();
  const rawLog = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'device-scans-')), 'raw.log');
  // Deliberately does NOT include 127.0.0.1 -- the fake device always
  // connects from there.
  const receiver = new DeviceReceiverService(fakeConfig({ DEVICE_ALLOWED_IPS: '10.0.0.99', DEVICE_RAW_LOG: rawLog }), service);
  const server = receiver.start(17006, '127.0.0.1');

  try {
    const socket = await connect(17006);
    const got = await readExactlyOrClose(socket, MESSAGE_A_LENGTH, 1000);
    assert.equal(got.length, 0, 'disallowed address must receive zero bytes before the connection closes');
  } finally {
    server.close();
  }
});

test('store failure: no message C, and no row is left behind', async () => {
  // claude_prompt.txt (Phase 1.3): must seed a matched, active employee --
  // an unmatched code is now rejected before scanRepo.save() is ever
  // called, so failNextSave would never be exercised otherwise. This also
  // directly covers test requirement #8: a genuine persistence error must
  // not be mislabeled with a rejection reasonCode.
  const { service, scanRepo, employeesByCode } = buildService();
  const matchedUserId = 'c0ffee00-0000-4000-8000-000000000004';
  employeesByCode.set(260831, { userId: matchedUserId, isActive: true });
  scanRepo.failNextSave = true;
  const rawLog = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'device-scans-')), 'raw.log');
  const receiver = new DeviceReceiverService(fakeConfig({ DEVICE_ALLOWED_IPS: '127.0.0.1', DEVICE_RAW_LOG: rawLog }), service);
  const server = receiver.start(17007, '127.0.0.1');

  try {
    const socket = await connect(17007);
    const a = await readExactlyOrClose(socket, MESSAGE_A_LENGTH);
    assert.deepEqual(a, MESSAGE_A_BYTES);
    socket.write(Buffer.from(SAMPLE_1_HEX, 'hex'));
    const rest = await readExactlyOrClose(socket, MESSAGE_C_LENGTH, 1000);
    assert.equal(rest.length, 0, 'no message C after a store failure');
    assert.equal(scanRepo.rows.length, 0);

    const rawLines = fs.readFileSync(rawLog, 'utf8').trim().split('\n');
    assert.equal(rawLines.length, 1);
    const logged = JSON.parse(rawLines[0]);
    assert.equal(logged.stored, false);
    assert.equal(logged.rejected, undefined, 'a genuine DB/save failure must not carry a rejection flag');
    assert.equal(logged.reasonCode, undefined, 'a genuine DB/save failure must not be mislabeled with an identity-rejection reasonCode');
    assert.ok(typeof logged.error === 'string' && logged.error.length > 0, 'a genuine DB/save failure must still log its real error message');
  } finally {
    server.close();
  }
});

// claude_prompt.txt (Phase 1 -- Attendance Identity Refactoring): the
// fingerprint match path now goes core.employees.employee_code ->
// core.employees.user_id -> core.users.id, not TeamMember/
// core.users.employee_code. Proves the positive-match case directly --
// the three tests above only ever exercised the no-match path (an empty
// employeesByCode map, same as an empty TeamMember table before).
test('fingerprint matching: a device_user_code matched in core.employees stores that employee\'s core.users.id', async () => {
  const { service, scanRepo, employeesByCode } = buildService();
  const matchedUserId = 'c0ffee00-0000-4000-8000-000000000001';
  employeesByCode.set(260831, { userId: matchedUserId, isActive: true });

  const rawLog = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'device-scans-')), 'raw.log');
  const receiver = new DeviceReceiverService(fakeConfig({ DEVICE_ALLOWED_IPS: '127.0.0.1', DEVICE_RAW_LOG: rawLog }), service);
  const server = receiver.start(17008, '127.0.0.1');

  try {
    const socket = await connect(17008);
    const a = await readExactlyOrClose(socket, MESSAGE_A_LENGTH);
    assert.deepEqual(a, MESSAGE_A_BYTES);
    socket.write(Buffer.from(SAMPLE_1_HEX, 'hex'));
    const c = await readExactlyOrClose(socket, MESSAGE_C_LENGTH);
    assert.deepEqual(c, MESSAGE_C_BYTES, 'a matched scan must still be acknowledged');

    assert.equal(scanRepo.rows.length, 1);
    assert.equal(scanRepo.rows[0].deviceUserCode, '260831');
    assert.equal(scanRepo.rows[0].teamMemberId, matchedUserId, 'must store core.employees.user_id, not an arbitrary id');
  } finally {
    server.close();
  }
});

// claude_prompt.txt (Phase 1.2 -- Reject Inactive Users Before Persisting
// Fingerprint Scans): a code that matches a real core.employees row whose
// linked core.users.is_active is false must be rejected outright -- no
// device_scans row at all (not even with teamMemberId: null, the way a
// genuinely unmatched code is stored) -- and the device must get the same
// "not stored" transport signal (no Message C, connection closed) the
// receiver already uses for any other store failure, per that round's own
// "the protocol has no distinct rejected response, so preserve the
// established transport behavior" instruction. Mirrors "store failure: no
// message C, and no row is left behind" above almost exactly -- the
// difference is *why* storage fails (DeviceScansService itself rejects it,
// before ever calling scanRepo.save(), rather than scanRepo.save() itself
// throwing), which is exactly the distinction this test exists to prove.
test('fingerprint matching: an inactive employee\'s device_user_code is rejected -- no row, no Message C', async () => {
  const { service, scanRepo, employeesByCode } = buildService();
  const inactiveUserId = 'c0ffee00-0000-4000-8000-000000000002';
  employeesByCode.set(260831, { userId: inactiveUserId, isActive: false });

  const rawLog = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'device-scans-')), 'raw.log');
  const receiver = new DeviceReceiverService(fakeConfig({ DEVICE_ALLOWED_IPS: '127.0.0.1', DEVICE_RAW_LOG: rawLog }), service);
  const server = receiver.start(17009, '127.0.0.1');

  try {
    const socket = await connect(17009);
    const a = await readExactlyOrClose(socket, MESSAGE_A_LENGTH);
    assert.deepEqual(a, MESSAGE_A_BYTES);
    socket.write(Buffer.from(SAMPLE_1_HEX, 'hex'));

    const rest = await readExactlyOrClose(socket, MESSAGE_C_LENGTH, 1000);
    assert.equal(rest.length, 0, 'an inactive match must never be acknowledged with Message C');
    assert.equal(scanRepo.rows.length, 0, 'an inactive match must never be persisted, not even with a null user id');
    assert.equal(scanRepo.createCallCount, 0, 'an inactive match must never reach scanRepo.create()');
    assert.equal(scanRepo.saveCallCount, 0, 'an inactive match must never reach scanRepo.save()');

    // claude_prompt.txt (Phase 1.3): the receiver's catch block now logs a
    // structured rejection (rejected + reasonCode) instead of a generic
    // `error` string -- confirms the rejection is visible for diagnosis,
    // tagged with the correct reason, and recorded exactly once.
    const rawLines = fs.readFileSync(rawLog, 'utf8').trim().split('\n');
    assert.equal(rawLines.length, 1);
    const logged = JSON.parse(rawLines[0]);
    assert.equal(logged.stored, false);
    assert.equal(logged.rejected, true);
    assert.equal(logged.reasonCode, 'inactive_employee');
  } finally {
    server.close();
  }
});

// claude_prompt.txt (Phase 1.3 -- Reject Unmatched Fingerprint Scans Before
// Persistence): a device_user_code with no matching core.employees row at
// all must now also be rejected outright -- no device_scans row, not even
// with teamMemberId: null (the old, now-superseded behavior) -- and tagged
// with the distinct 'unmatched_employee_code' reasonCode so it is never
// confused with the 'inactive_employee' case above. Mirrors that test
// exactly except for the seed (none at all) and the expected reasonCode.
test('fingerprint matching: an unmatched device_user_code is rejected -- no row, no Message C', async () => {
  const { service, scanRepo } = buildService();
  // employeesByCode left empty: no core.employees row holds this code.

  const rawLog = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'device-scans-')), 'raw.log');
  const receiver = new DeviceReceiverService(fakeConfig({ DEVICE_ALLOWED_IPS: '127.0.0.1', DEVICE_RAW_LOG: rawLog }), service);
  const server = receiver.start(17011, '127.0.0.1');

  try {
    const socket = await connect(17011);
    const a = await readExactlyOrClose(socket, MESSAGE_A_LENGTH);
    assert.deepEqual(a, MESSAGE_A_BYTES);
    socket.write(Buffer.from(SAMPLE_1_HEX, 'hex'));

    const rest = await readExactlyOrClose(socket, MESSAGE_C_LENGTH, 1000);
    assert.equal(rest.length, 0, 'an unmatched code must never be acknowledged with Message C');
    assert.equal(scanRepo.rows.length, 0, 'an unmatched code must never be persisted, not even with a null user id');
    assert.equal(scanRepo.createCallCount, 0, 'an unmatched code must never reach scanRepo.create()');
    assert.equal(scanRepo.saveCallCount, 0, 'an unmatched code must never reach scanRepo.save()');

    const rawLines = fs.readFileSync(rawLog, 'utf8').trim().split('\n');
    assert.equal(rawLines.length, 1);
    const logged = JSON.parse(rawLines[0]);
    assert.equal(logged.stored, false);
    assert.equal(logged.rejected, true);
    assert.equal(logged.reasonCode, 'unmatched_employee_code');
  } finally {
    server.close();
  }
});

// claude_prompt.txt ("Fix: restore the device receiver startup", decision
// 6) -- the three tests above all call start() directly, which is why the
// missing onModuleInit() wiring (the actual production bug, per
// PROGRESS_LOG.md v46) went uncaught. These three go through
// onModuleInit()/onModuleDestroy() instead, matching how DeviceScansModule
// actually invokes this service. Test ports only, never 7005.

function waitFor(condition: () => boolean, timeoutMs = 2000, intervalMs = 20): Promise<void> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const check = () => {
      if (condition()) {
        resolve();
        return;
      }
      if (Date.now() - start >= timeoutMs) {
        reject(new Error('waitFor: condition never became true'));
        return;
      }
      setTimeout(check, intervalMs);
    };
    check();
  });
}

test('onModuleInit: DEVICE_RECEIVER_ENABLED=true starts the receiver and it serves the fake device', async () => {
  // claude_prompt.txt (Phase 1.3): seed a matched, active employee -- an
  // unmatched code is now rejected before scanRepo.create()/save(), so
  // this lifecycle-hook test needs a real match to reach storage at all.
  const { service, scanRepo, employeesByCode } = buildService();
  const matchedUserId = 'c0ffee00-0000-4000-8000-000000000005';
  employeesByCode.set(260831, { userId: matchedUserId, isActive: true });
  const rawLog = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'device-scans-')), 'raw.log');
  const receiver = new DeviceReceiverService(
    fakeConfig({
      DEVICE_RECEIVER_ENABLED: 'true',
      DEVICE_RECEIVER_PORT: '17010',
      DEVICE_ALLOWED_IPS: '127.0.0.1',
      DEVICE_RAW_LOG: rawLog,
    }),
    service,
  );

  try {
    receiver.onModuleInit();

    const socket = await connect(17010);
    const a = await readExactlyOrClose(socket, MESSAGE_A_LENGTH);
    assert.deepEqual(a, MESSAGE_A_BYTES);
    socket.write(Buffer.from(SAMPLE_1_HEX, 'hex'));
    const c = await readExactlyOrClose(socket, MESSAGE_C_LENGTH);
    assert.deepEqual(c, MESSAGE_C_BYTES);
    socket.destroy();

    assert.equal(scanRepo.rows.length, 1);
    assert.equal(scanRepo.rows[0].deviceUserCode, '260831');
    assert.equal(scanRepo.rows[0].teamMemberId, matchedUserId);
  } finally {
    receiver.onModuleDestroy();
  }
});

function canConnect(port: number, timeoutMs = 300): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    const fail = () => {
      socket.destroy();
      resolve(false);
    };
    socket.setTimeout(timeoutMs, fail);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', fail);
  });
}

test('onModuleInit: DEVICE_RECEIVER_ENABLED absent (or not "true") opens no listener', async () => {
  const { service } = buildService();

  // Absent entirely.
  const receiverUnset = new DeviceReceiverService(fakeConfig({ DEVICE_RECEIVER_PORT: '17011' }), service);
  receiverUnset.onModuleInit();
  assert.equal(await canConnect(17011), false, 'DEVICE_RECEIVER_ENABLED absent must not open a listener');
  receiverUnset.onModuleDestroy();

  // Explicitly not "true".
  const receiverFalse = new DeviceReceiverService(
    fakeConfig({ DEVICE_RECEIVER_ENABLED: 'false', DEVICE_RECEIVER_PORT: '17011' }),
    service,
  );
  receiverFalse.onModuleInit();
  assert.equal(await canConnect(17011), false, 'DEVICE_RECEIVER_ENABLED=false must not open a listener');
  receiverFalse.onModuleDestroy();
});

test('onModuleInit: a port already in use is logged, not thrown, and the process keeps running', async () => {
  const { service } = buildService();
  // Bound on 0.0.0.0, matching exactly what onModuleInit()'s own start()
  // call uses -- binding this blocker to 127.0.0.1 only would let the
  // receiver's 0.0.0.0 bind succeed alongside it (observed on Windows),
  // so the two must share the same host for a genuine EADDRINUSE.
  const blocker = net.createServer();
  await new Promise<void>((resolve) => blocker.listen(17012, '0.0.0.0', resolve));

  const receiver = new DeviceReceiverService(
    fakeConfig({ DEVICE_RECEIVER_ENABLED: 'true', DEVICE_RECEIVER_PORT: '17012', DEVICE_ALLOWED_IPS: '127.0.0.1' }),
    service,
  );

  // Monkeypatch Logger.error for the duration of this test only, so we can
  // see the one line onModuleInit() is supposed to emit without a real
  // logger backend. Restored in `finally`, win or lose.
  const errors: string[] = [];
  const originalError = Logger.prototype.error;
  Logger.prototype.error = function (message?: unknown, ...rest: unknown[]) {
    errors.push(String(message));
    return originalError.apply(this, [message, ...rest] as Parameters<typeof originalError>);
  };

  try {
    assert.doesNotThrow(() => receiver.onModuleInit(), 'a bind failure must not throw out of onModuleInit');
    // EADDRINUSE arrives on the server's 'error' event asynchronously.
    await waitFor(() => errors.length > 0, 2000);
    assert.ok(
      errors.some((e) => e.includes('17012') && /EADDRINUSE/i.test(e)),
      `expected one error line naming the port and EADDRINUSE, got: ${JSON.stringify(errors)}`,
    );
  } finally {
    Logger.prototype.error = originalError;
    receiver.onModuleDestroy();
    blocker.close();
  }
});
