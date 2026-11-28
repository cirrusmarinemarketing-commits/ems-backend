"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const crypto_1 = require("crypto");
const pg_1 = require("pg");
const typeorm_1 = require("typeorm");
const common_1 = require("@nestjs/common");
const app_attendance_service_1 = require("./app-attendance.service");
const device_scan_entity_1 = require("../device-scans/entities/device-scan.entity");
const storage_service_1 = require("../storage/storage.service");
// claude_prompt.txt (v152 -- App Attendance Transaction Idempotency Tests &
// Storage Permission Review, Part A): `submitEvent()`'s idempotency
// guarantee (the pg advisory transaction lock + `INSERT ... ON CONFLICT DO
// NOTHING` + the deferred-photo-validation-error mechanism added in v151)
// is server-side Postgres behavior -- a plain-fake repository (this
// codebase's normal `node:test` convention, see app-attendance.service.
// spec.ts) can record what query SHAPE was requested but cannot actually
// enforce a unique partial index, run a real advisory lock, or roll back a
// real transaction on a thrown error. None of that is meaningfully
// mockable without the mock simply asserting its own hard-coded behavior
// back at itself -- exactly the "mock that makes it look like the database
// transaction was verified when it wasn't" the task explicitly forbids.
//
// This file therefore stands up a REAL, disposable Postgres database
// (created here, dropped in `after()` no matter how the run ends) and runs
// `AppAttendanceService.submitEvent()` against a REAL TypeORM DataSource
// connected to it -- same connection credentials as `.env` (this session's
// own confirmed local-development Postgres instance -- see PROGRESS_LOG.md
// v150), but a brand-new, uniquely-named database, never cirrus_db itself.
// Per the project's own standing rule ("test only on scratch DBs created
// from the newest schema dump; dropped afterward"), the scratch schema
// below is a hand-reduced subset of the real hr.device_scans /
// core.employees / core.users tables (exact column types, exact NOT NULL/
// CHECK constraints, exact unique indexes the idempotency logic actually
// depends on) PLUS the not-yet-applied `photo_storage_key` column -- this
// does NOT run the real migration file, and does NOT touch cirrb_db/the
// live database at all; it is a manually-authored CREATE TABLE scoped
// entirely to this disposable database, dropped when this file finishes.
//
// `AppAttendanceService`'s other two dependencies (`deviceScansService`,
// `storageService`) are still plain fakes, same as the existing unit
// spec -- neither is what this file is testing (window-definition lookup
// and storage-key existence are both already covered, respectively, by
// device-scans tests and storage.service.spec.ts/app-attendance.service.
// spec.ts's own `resolveAttendancePhotoKey` unit tests). What's new here is
// exercising the REAL dataSource/transaction/advisory-lock/ON CONFLICT
// path those fakes can never exercise.
const SCRATCH_DB = `cirrus_test_v152_${(0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 12)}`;
const connectionBase = {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
};
let dataSource;
let scanRepo;
// A single, intentionally wide "all day" window (fromMinutes 0..1440,
// kind 'in', no reference time) so every test's scan -- whatever the real
// wall-clock time happens to be when this suite runs -- always matches
// exactly one window and always lands in the same, deterministic work
// date. This is a fake AttendanceWindow row, standing in for
// DeviceScansService.findAllWindows() -- the window LOOKUP mechanism is
// not what this file tests.
const FAKE_WINDOW = {
    id: 'window-1',
    code: 'all_day',
    kind: 'in',
    fromTime: '00:00',
    untilTime: '23:59',
    referenceTime: null,
    graceMinutes: 0,
    sortOrder: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
};
function fakeDeviceScansService() {
    return { findAllWindows: async () => [FAKE_WINDOW] };
}
// Controllable fake for StorageService -- `resolveAttendancePhotoKey`
// (app-attendance.service.ts) is the only thing that calls it, and its own
// unit tests (app-attendance.service.spec.ts) already cover every branch
// of THAT method in isolation. Here it only needs to produce one of three
// shapes per test: "a valid key owned by this test's user", "a key owned
// by someone else", or "a key that parses but was never actually
// uploaded".
function fakeStorageService(mode, ownerUserId) {
    return {
        parseStorageKey: (key) => {
            if (mode === 'wrong-owner')
                return { category: storage_service_1.StorageCategory.ATTENDANCE, employeeId: (0, crypto_1.randomUUID)() };
            return { category: storage_service_1.StorageCategory.ATTENDANCE, employeeId: ownerUserId };
        },
        exists: async () => mode !== 'not-uploaded',
    };
}
function fakeConfigService() {
    // APP_ATTENDANCE_REQUIRE_PHOTO stays unset/disabled throughout this
    // file -- claude_prompt.txt v152's own scope restriction ("ห้ามเปิด
    // APP_ATTENDANCE_REQUIRE_PHOTO=true") -- these tests are about
    // idempotency, not the enforcement toggle (already covered by v151's
    // own resolveAttendancePhotoKey unit tests).
    return { get: () => undefined };
}
function makeService(storageService) {
    return new app_attendance_service_1.AppAttendanceService(scanRepo, dataSource, fakeDeviceScansService(), storageService, fakeConfigService());
}
(0, node_test_1.before)(async () => {
    const admin = new pg_1.Client({ ...connectionBase, database: process.env.DB_DATABASE });
    await admin.connect();
    try {
        await admin.query(`CREATE DATABASE "${SCRATCH_DB}"`);
    }
    finally {
        await admin.end();
    }
    const schema = new pg_1.Client({ ...connectionBase, database: SCRATCH_DB });
    await schema.connect();
    try {
        // Reduced to exactly the columns/constraints/indexes submitEvent()
        // actually reads or writes, plus the not-yet-live photo_storage_key
        // column -- cross-checked against database/schema_dump_34.sql's real
        // hr.device_scans definition (PROGRESS_LOG.md v150/v151) for every
        // type/constraint included here.
        await schema.query(`
      CREATE SCHEMA core;
      CREATE SCHEMA hr;

      CREATE TABLE core.users (
        id uuid PRIMARY KEY
      );

      CREATE TABLE core.employees (
        user_id uuid NOT NULL REFERENCES core.users(id),
        employee_code text,
        employment_status text NOT NULL
      );

      CREATE TABLE hr.device_scans (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        device_id text NOT NULL,
        machine_no integer NOT NULL,
        device_user_code bigint NOT NULL,
        user_id uuid REFERENCES core.users(id) ON DELETE SET NULL,
        scanned_at timestamptz NOT NULL,
        received_at timestamptz NOT NULL,
        work_date date NOT NULL,
        window_code text,
        counted boolean NOT NULL,
        not_counted_reason text,
        flag text,
        late_minutes integer,
        early_leave_minutes integer,
        created_at timestamptz NOT NULL DEFAULT now(),
        source varchar(20) NOT NULL DEFAULT 'fingerprint',
        client_request_id uuid,
        latitude double precision,
        longitude double precision,
        accuracy double precision,
        over_time integer,
        photo_storage_key text,
        CONSTRAINT chk_device_scans_app_requires_client_request_id
          CHECK (((source)::text <> 'app'::text) OR (client_request_id IS NOT NULL))
      );

      -- The exact two indexes submitEvent()'s idempotency contract depends
      -- on: the targeted ON CONFLICT clause names idx_device_scans_app_
      -- idempotency explicitly, and the dedup index is what would otherwise
      -- raise an uncaught 23505 for an unrelated collision.
      CREATE UNIQUE INDEX idx_device_scans_app_idempotency
        ON hr.device_scans (user_id, client_request_id) WHERE ((source)::text = 'app'::text);
      CREATE UNIQUE INDEX idx_device_scans_dedup
        ON hr.device_scans (device_id, device_user_code, scanned_at);
    `);
    }
    finally {
        await schema.end();
    }
    dataSource = new typeorm_1.DataSource({
        type: 'postgres',
        host: connectionBase.host,
        port: connectionBase.port,
        // TypeORM's PostgresConnectionOptions uses `username`, not pg.Client's
        // own `user` key -- spreading connectionBase directly here silently
        // drops the credential (an unrecognized `user` field) and the
        // underlying pg driver falls back to the OS username, which then fails
        // password authentication against this real Postgres instance. Found
        // by reproducing the exact failure in isolation against a disposable
        // probe database before writing any test assertion around it.
        username: connectionBase.user,
        password: connectionBase.password,
        database: SCRATCH_DB,
        entities: [device_scan_entity_1.DeviceScan],
        synchronize: false,
    });
    await dataSource.initialize();
    scanRepo = dataSource.getRepository(device_scan_entity_1.DeviceScan);
});
(0, node_test_1.after)(async () => {
    // claude_prompt.txt (v152): the DROP must run even if destroy() itself
    // throws (e.g. the DataSource never finished initializing) -- an earlier
    // version of this hook let a destroy() failure skip the DROP entirely,
    // leaking scratch databases on this Postgres instance across failed
    // runs. Found and fixed during this same round (see PROGRESS_LOG.md's
    // own v152 report) -- cleanup is now unconditional.
    try {
        await dataSource?.destroy();
    }
    catch {
        // ignored -- cleanup below must still run
    }
    const admin = new pg_1.Client({ ...connectionBase, database: process.env.DB_DATABASE });
    await admin.connect();
    try {
        await admin.query(`DROP DATABASE IF EXISTS "${SCRATCH_DB}"`);
    }
    finally {
        await admin.end();
    }
});
let userId;
let employeeCode;
(0, node_test_1.beforeEach)(async () => {
    userId = (0, crypto_1.randomUUID)();
    employeeCode = String(Math.floor(Math.random() * 1_000_000_000));
    await dataSource.query('INSERT INTO core.users (id) VALUES ($1)', [userId]);
    await dataSource.query('INSERT INTO core.employees (user_id, employee_code, employment_status) VALUES ($1, $2, $3)', [userId, employeeCode, 'active']);
});
async function rowsFor(clientRequestId) {
    return dataSource.query('SELECT * FROM hr.device_scans WHERE client_request_id = $1', [clientRequestId]);
}
// --- Test 1 — Successful First Submission --------------------------------
(0, node_test_1.test)('Test 1 — first submission: inserts exactly one row with the validated photo_storage_key persisted', async () => {
    const clientRequestId = (0, crypto_1.randomUUID)();
    const selfieStorageKey = `attendance/${userId}/2026-11-01/a.jpg`;
    const service = makeService(fakeStorageService('valid-own', userId));
    const result = await service.submitEvent(userId, { clientRequestId, selfieStorageKey });
    strict_1.default.equal(result.replay, false);
    strict_1.default.equal(result.event.photoStorageKey, selfieStorageKey);
    const rows = await rowsFor(clientRequestId);
    strict_1.default.equal(rows.length, 1, 'exactly one record for this client_request_id');
    strict_1.default.equal(rows[0].photo_storage_key, selfieStorageKey);
});
// --- Test 2 — Retry After Lost Response ----------------------------------
(0, node_test_1.test)('Test 2 — retry after lost response: identical retry returns the original event, no duplicate row', async () => {
    const clientRequestId = (0, crypto_1.randomUUID)();
    const selfieStorageKey = `attendance/${userId}/2026-11-01/a.jpg`;
    const service = makeService(fakeStorageService('valid-own', userId));
    const dto = { clientRequestId, selfieStorageKey };
    const first = await service.submitEvent(userId, dto);
    strict_1.default.equal(first.replay, false);
    const retry = await service.submitEvent(userId, dto);
    strict_1.default.equal(retry.replay, true, 'the retry must be reported as a replay, not a fresh insert');
    strict_1.default.equal(retry.event.id, first.event.id, 'the retry must return the SAME row, never a new one');
    const rows = await rowsFor(clientRequestId);
    strict_1.default.equal(rows.length, 1, 'no duplicate record was created by the retry');
});
// --- Test 3 — Retry Without Photo Key ------------------------------------
(0, node_test_1.test)('Test 3 — retry without a photo key: original event (and its original photo_storage_key) is returned unchanged, not rejected', async () => {
    const clientRequestId = (0, crypto_1.randomUUID)();
    const selfieStorageKey = `attendance/${userId}/2026-11-01/a.jpg`;
    const service = makeService(fakeStorageService('valid-own', userId));
    const first = await service.submitEvent(userId, { clientRequestId, selfieStorageKey });
    strict_1.default.equal(first.replay, false);
    // Retry omits selfieStorageKey entirely -- must still succeed as a
    // replay, must NOT be rejected for "missing photo" (enforcement is
    // disabled by default -- see fakeConfigService above), and must return
    // the ORIGINAL photo_storage_key, never overwritten with null.
    const retry = await service.submitEvent(userId, { clientRequestId });
    strict_1.default.equal(retry.replay, true);
    strict_1.default.equal(retry.event.id, first.event.id);
    strict_1.default.equal(retry.event.photoStorageKey, selfieStorageKey, "the retry's missing key must never clobber the original");
    const rows = await rowsFor(clientRequestId);
    strict_1.default.equal(rows.length, 1);
    strict_1.default.equal(rows[0].photo_storage_key, selfieStorageKey);
});
// --- Test 4 — Retry With Invalid Photo Key -------------------------------
(0, node_test_1.test)('Test 4 — retry with an invalid/wrong-owner photo key: idempotency wins, original event and key are returned, no exception', async () => {
    const clientRequestId = (0, crypto_1.randomUUID)();
    const selfieStorageKey = `attendance/${userId}/2026-11-01/a.jpg`;
    const firstService = makeService(fakeStorageService('valid-own', userId));
    const first = await firstService.submitEvent(userId, { clientRequestId, selfieStorageKey });
    strict_1.default.equal(first.replay, false);
    // This retry's own key belongs to a DIFFERENT employee -- in isolation
    // this would throw ForbiddenException (see Test 6 / the v151 unit
    // tests), but because client_request_id already has a committed row,
    // the INSERT is suppressed by ON CONFLICT DO NOTHING before the deferred
    // error is ever consulted -- the task's own explicit idempotency
    // contract: a replay must win over a validation condition on the retry
    // itself.
    const retryService = makeService(fakeStorageService('wrong-owner', userId));
    const retry = await retryService.submitEvent(userId, {
        clientRequestId,
        selfieStorageKey: `attendance/someone-else/2026-11-01/bad.jpg`,
    });
    strict_1.default.equal(retry.replay, true);
    strict_1.default.equal(retry.event.id, first.event.id);
    strict_1.default.equal(retry.event.photoStorageKey, selfieStorageKey, 'the original key must be preserved, never replaced by the invalid retry key');
    const rows = await rowsFor(clientRequestId);
    strict_1.default.equal(rows.length, 1, 'no duplicate event was created by the rejected-looking retry');
});
// --- Test 5 — Different Request ID ---------------------------------------
(0, node_test_1.test)('Test 5 — a different client_request_id is processed as an independent event, never treated as a replay', async () => {
    const clientRequestIdA = (0, crypto_1.randomUUID)();
    const clientRequestIdB = (0, crypto_1.randomUUID)();
    const service = makeService(fakeStorageService('valid-own', userId));
    const eventA = await service.submitEvent(userId, {
        clientRequestId: clientRequestIdA,
        selfieStorageKey: `attendance/${userId}/2026-11-01/a.jpg`,
    });
    const eventB = await service.submitEvent(userId, {
        clientRequestId: clientRequestIdB,
        selfieStorageKey: `attendance/${userId}/2026-11-01/b.jpg`,
    });
    strict_1.default.equal(eventA.replay, false);
    strict_1.default.equal(eventB.replay, false, 'a different client_request_id must never be classified as a replay');
    strict_1.default.notEqual(eventA.event.id, eventB.event.id);
    const rowsA = await rowsFor(clientRequestIdA);
    const rowsB = await rowsFor(clientRequestIdB);
    strict_1.default.equal(rowsA.length, 1);
    strict_1.default.equal(rowsB.length, 1);
});
// --- Test 6 — Failed First Submission --------------------------------------
(0, node_test_1.test)('Test 6 — a first submission that cannot complete leaves no partial record, and a later retry with the same request ID succeeds normally', async () => {
    const clientRequestId = (0, crypto_1.randomUUID)();
    // claude_prompt.txt v152 Part A's own instruction: do not fabricate an
    // unrelated mock failure that only LOOKS like a database transaction was
    // exercised. This uses the real, already-shipped v151 mechanism instead
    // -- a wrong-owner photo key on a brand-new client_request_id is a
    // genuine failure the real transaction actually hits: the INSERT
    // succeeds (nothing to conflict with yet), submitEvent then throws the
    // deferred ForbiddenException, and TypeORM's dataSource.transaction()
    // issues a real ROLLBACK before the error propagates -- not a stub that
    // merely returns a rejected promise.
    const failingService = makeService(fakeStorageService('wrong-owner', userId));
    await strict_1.default.rejects(() => failingService.submitEvent(userId, {
        clientRequestId,
        selfieStorageKey: `attendance/someone-else/2026-11-01/bad.jpg`,
    }), common_1.ForbiddenException);
    const rowsAfterFailure = await rowsFor(clientRequestId);
    strict_1.default.equal(rowsAfterFailure.length, 0, 'the rolled-back transaction must leave no partial/orphaned record');
    // Retry with the SAME client_request_id, cause fixed (a valid key this
    // time) -- must proceed as a perfectly normal, fresh submission, not be
    // mistaken for a replay (there was never a committed row to replay).
    const fixedSelfieKey = `attendance/${userId}/2026-11-01/fixed.jpg`;
    const retryService = makeService(fakeStorageService('valid-own', userId));
    const retry = await retryService.submitEvent(userId, { clientRequestId, selfieStorageKey: fixedSelfieKey });
    strict_1.default.equal(retry.replay, false, 'this is a genuinely new submission, not a replay of a never-committed attempt');
    strict_1.default.equal(retry.event.photoStorageKey, fixedSelfieKey);
    const rowsAfterRetry = await rowsFor(clientRequestId);
    strict_1.default.equal(rowsAfterRetry.length, 1, 'exactly one row exists once the retry succeeds');
});
// --- Part D (v153) — Concurrent Idempotency ------------------------------
//
// claude_prompt.txt (v153 -- Table-Aware Attendance Storage Authorization &
// Concurrent Idempotency Test, Part D): Tests 1-6 above each call
// `submitEvent()` and fully `await` it before the next one starts --
// genuinely testing sequential retries, but never proving the advisory
// lock actually SERIALIZES two requests that arrive at the same time. This
// section does.
//
// "Inspect whether the current test can reliably exercise actual
// concurrent execution": `Promise.all([serviceA.submitEvent(...),
// serviceB.submitEvent(...)])` dispatches BOTH calls in the same Node.js
// tick, before either's first `await` yields control back -- both reach
// their own `pg_advisory_xact_lock(...)` call as two independent, already
// in-flight database round trips, not one waiting for the other to
// finish first. This is genuine concurrency at the one layer that
// actually matters here (the database connection), not an illusion
// created by sequential `await`s dressed up to look parallel.
//
// As a DETERMINISTIC check on top of that reasoning (not just an
// argument): a `recordedAt` timestamp is captured the instant each call's
// own `StorageService.exists()` fake resolves (the last async step before
// `submitEvent` opens its transaction) and asserted to fall within a tight
// window of each other, below -- proving both calls were genuinely
// in-flight together, not one having already finished before the other
// began.
//
// Run 5 times with a fresh client_request_id each iteration (not just
// once) -- a race condition that is only SOMETIMES caught by the advisory
// lock would otherwise pass this test by luck on a single run.
function fakeStorageServiceWithTiming(ownerUserId, probe) {
    return {
        parseStorageKey: (key) => {
            void key;
            return { category: storage_service_1.StorageCategory.ATTENDANCE, employeeId: ownerUserId };
        },
        exists: async () => {
            probe.recordedAt.push(Date.now());
            return true;
        },
    };
}
(0, node_test_1.test)('Concurrent — two simultaneous requests (same user_id, same work_date, same client_request_id, same valid photo key) are serialized correctly by the real advisory lock', async () => {
    for (let iteration = 0; iteration < 5; iteration++) {
        const clientRequestId = (0, crypto_1.randomUUID)();
        const selfieStorageKey = `attendance/${userId}/2026-11-01/concurrent-${iteration}.jpg`;
        const dto = { clientRequestId, selfieStorageKey };
        const probe = { recordedAt: [] };
        const serviceA = makeService(fakeStorageServiceWithTiming(userId, probe));
        const serviceB = makeService(fakeStorageServiceWithTiming(userId, probe));
        // Both calls issued in the same tick -- neither is awaited before the
        // other starts. This is the actual concurrent dispatch, not two
        // sequential calls that merely look parallel in the source.
        const [resultA, resultB] = await Promise.all([
            serviceA.submitEvent(userId, dto),
            serviceB.submitEvent(userId, dto),
        ]);
        // Deterministic proof of overlap: both calls' own pre-transaction
        // async work (resolveEmployeeEligibility, loadWindowDefs, photo
        // validation) completed within a tight window of each other --
        // neither request had already finished its entire pre-transaction
        // phase (let alone the transaction itself, which is strictly later)
        // before the other's own pre-transaction phase even began.
        strict_1.default.equal(probe.recordedAt.length, 2, 'both calls must have reached the photo-validation step');
        const [t1, t2] = probe.recordedAt;
        strict_1.default.ok(Math.abs(t1 - t2) < 200, `both requests' pre-transaction phases must overlap (observed gap: ${Math.abs(t1 - t2)}ms)`);
        // 1. Both requests complete according to the existing API contract
        // (neither throws) -- already true by virtue of reaching this line.
        // 2 & 6. Exactly one database row.
        const rows = await rowsFor(clientRequestId);
        strict_1.default.equal(rows.length, 1, `iteration ${iteration}: exactly one row must exist, never two`);
        // 3. Both results refer to the same database event id.
        strict_1.default.equal(resultA.event.id, resultB.event.id, `iteration ${iteration}: both results must refer to the same row`);
        // 4. Exactly one result is the original insertion, the other a
        // replay -- the current service contract's own {event, replay} shape.
        const replayFlags = [resultA.replay, resultB.replay].sort();
        strict_1.default.deepEqual(replayFlags, [false, true], `iteration ${iteration}: exactly one fresh insert and one replay, never two of either`);
        // 5. The original photo_storage_key is preserved on BOTH results --
        // whichever one is reported as the replay must reflect the value the
        // winning insert actually wrote, not anything of its own.
        strict_1.default.equal(resultA.event.photoStorageKey, selfieStorageKey, `iteration ${iteration}`);
        strict_1.default.equal(resultB.event.photoStorageKey, selfieStorageKey, `iteration ${iteration}`);
        strict_1.default.equal(rows[0].photo_storage_key, selfieStorageKey, `iteration ${iteration}`);
    }
});
