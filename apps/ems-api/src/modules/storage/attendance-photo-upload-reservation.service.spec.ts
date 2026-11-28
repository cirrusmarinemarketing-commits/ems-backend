import 'dotenv/config';
import { test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { AttendancePhotoUploadReservationService } from './attendance-photo-upload-reservation.service';
import { AttendancePhotoUploadConfig } from './attendance-photo-upload.config';
import { LocalDiskStorageProvider } from './local-disk-storage.provider';
import { StorageService, StorageCategory } from './storage.service';

// claude_prompt.txt (v170 -- Backend Attendance Photo Upload Idempotency
// Implementation): this service is fundamentally a set of hand-crafted
// conditional SQL statements whose entire point is real PostgreSQL
// row-locking/conflict semantics (the `<=`/`>` lease boundary, `ON
// CONFLICT`, concurrent `UPDATE`s) -- a fake DataSource would never
// actually exercise any of that. This follows the exact, already-
// established v152/v153 pattern (see
// attendance-storage-authorization.service.spec.ts's own comment): a
// real, disposable, uniquely-named scratch Postgres database, created and
// dropped here, never cirrus_db. Combined with a real scratch filesystem
// directory (device-scans/device-receiver.spec.ts's own convention) for
// StorageService/LocalDiskStorageProvider, since this service's
// correctness is equally about real fs.link() semantics, not just SQL.

const connectionBase = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
};

const SCRATCH_DB = `cirrus_test_v170_${randomUUID().replace(/-/g, '').slice(0, 12)}`;

const SCHEMA_SQL = `
  CREATE SCHEMA hr;

  CREATE TABLE hr.attendance_photo_uploads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    upload_request_id uuid NOT NULL,
    storage_key text NOT NULL,
    content_sha256 text NOT NULL,
    mime_type text NOT NULL,
    status text NOT NULL DEFAULT 'reserved',
    owner_token uuid NOT NULL,
    lease_generation integer NOT NULL DEFAULT 1,
    lease_expires_at timestamptz NOT NULL,
    reserved_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz,
    CONSTRAINT chk_attendance_photo_uploads_status CHECK (status IN ('reserved', 'completed')),
    CONSTRAINT chk_attendance_photo_uploads_generation_positive CHECK (lease_generation >= 1)
  );

  CREATE UNIQUE INDEX idx_attendance_photo_uploads_identity
    ON hr.attendance_photo_uploads (user_id, upload_request_id);

  CREATE FUNCTION hr.protect_attendance_photo_upload_identity()
  RETURNS trigger AS $$
  BEGIN
    IF NEW.content_sha256 IS DISTINCT FROM OLD.content_sha256 THEN
      RAISE EXCEPTION 'content_sha256 is immutable once set on hr.attendance_photo_uploads';
    END IF;
    IF NEW.storage_key IS DISTINCT FROM OLD.storage_key THEN
      RAISE EXCEPTION 'storage_key is immutable once set on hr.attendance_photo_uploads';
    END IF;
    IF NEW.mime_type IS DISTINCT FROM OLD.mime_type THEN
      RAISE EXCEPTION 'mime_type is immutable once set on hr.attendance_photo_uploads';
    END IF;
    RETURN NEW;
  END;
  $$ LANGUAGE plpgsql;

  CREATE TRIGGER trg_attendance_photo_uploads_immutable
    BEFORE UPDATE ON hr.attendance_photo_uploads
    FOR EACH ROW EXECUTE FUNCTION hr.protect_attendance_photo_upload_identity();
`;

let dataSource: DataSource;
let scratchDir: string;
let previousRoot: string | undefined;
let storageService: StorageService;

function makeConfig(overrides: Record<string, string> = {}): AttendancePhotoUploadConfig {
  const configService = {
    get: (key: string) => overrides[key],
  } as unknown as ConfigService;
  return new AttendancePhotoUploadConfig(configService);
}

function makeService(overrides: Record<string, string> = {}): AttendancePhotoUploadReservationService {
  return new AttendancePhotoUploadReservationService(dataSource, storageService, makeConfig(overrides));
}

function makeFile(content: string, mimetype = 'image/jpeg'): { buffer: Buffer; originalname?: string; mimetype: string } {
  return { buffer: Buffer.from(content), originalname: 'photo.jpg', mimetype };
}

before(async () => {
  const admin = new Client({ ...connectionBase, database: process.env.DB_DATABASE });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${SCRATCH_DB}"`);
  } finally {
    await admin.end();
  }

  const schema = new Client({ ...connectionBase, database: SCRATCH_DB });
  await schema.connect();
  try {
    await schema.query(SCHEMA_SQL);
  } finally {
    await schema.end();
  }

  dataSource = new DataSource({
    type: 'postgres',
    host: connectionBase.host,
    port: connectionBase.port,
    username: connectionBase.user,
    password: connectionBase.password,
    database: SCRATCH_DB,
    entities: [],
    synchronize: false,
  });
  await dataSource.initialize();
});

after(async () => {
  await dataSource.destroy().catch(() => undefined);
  const admin = new Client({ ...connectionBase, database: process.env.DB_DATABASE });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS "${SCRATCH_DB}"`);
  } finally {
    await admin.end();
  }
});

beforeEach(async () => {
  await dataSource.query('TRUNCATE hr.attendance_photo_uploads');
  scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendance-photo-upload-reservation-'));
  previousRoot = process.env.STORAGE_LOCAL_ROOT;
  process.env.STORAGE_LOCAL_ROOT = scratchDir;
  storageService = new StorageService(new LocalDiskStorageProvider());
});

afterEach(() => {
  if (previousRoot === undefined) {
    delete process.env.STORAGE_LOCAL_ROOT;
  } else {
    process.env.STORAGE_LOCAL_ROOT = previousRoot;
  }
  fs.rmSync(scratchDir, { recursive: true, force: true });
});

const USER_ID = '11111111-1111-1111-1111-111111111111';

// --- Fresh reservation / idempotent recovery -----------------------------

test('a fresh upload is published and the reservation is marked completed', async () => {
  const service = makeService();
  const uploadRequestId = randomUUID();
  const result = await service.uploadOrRecover({
    userId: USER_ID,
    uploadRequestId,
    category: StorageCategory.ATTENDANCE,
    file: makeFile('photo-bytes'),
  });

  assert.ok(result.storageKey.startsWith(`attendance/${USER_ID}/`));
  const rows = await dataSource.query('SELECT status, lease_generation FROM hr.attendance_photo_uploads WHERE upload_request_id = $1', [uploadRequestId]);
  assert.equal(rows[0].status, 'completed');
  assert.equal(rows[0].lease_generation, 1);
});

test('same identity + same content, retried after completion -- returns the SAME storage key, no second file write', async () => {
  const service = makeService();
  const uploadRequestId = randomUUID();
  const file = makeFile('identical-bytes');

  const first = await service.uploadOrRecover({ userId: USER_ID, uploadRequestId, category: StorageCategory.ATTENDANCE, file });
  const second = await service.uploadOrRecover({ userId: USER_ID, uploadRequestId, category: StorageCategory.ATTENDANCE, file });

  assert.equal(first.storageKey, second.storageKey);
  const rows = await dataSource.query('SELECT count(*) FROM hr.attendance_photo_uploads WHERE upload_request_id = $1', [uploadRequestId]);
  assert.equal(Number(rows[0].count), 1, 'exactly one reservation row must exist for this identity');
});

test('same identity + different content is rejected before any filesystem write, original content untouched', async () => {
  const service = makeService();
  const uploadRequestId = randomUUID();

  const first = await service.uploadOrRecover({
    userId: USER_ID,
    uploadRequestId,
    category: StorageCategory.ATTENDANCE,
    file: makeFile('original-content'),
  });

  await assert.rejects(
    () =>
      service.uploadOrRecover({
        userId: USER_ID,
        uploadRequestId,
        category: StorageCategory.ATTENDANCE,
        file: makeFile('DIFFERENT-content'),
      }),
    (err: unknown) => {
      assert.match((err as Error).message, /uploadRequestId/);
      return true;
    },
  );

  const readBack = await storageService.read(first.storageKey);
  assert.equal(readBack?.toString(), 'original-content');
});

test('same identity + different MIME type is rejected the same way as a content mismatch', async () => {
  const service = makeService();
  const uploadRequestId = randomUUID();
  await service.uploadOrRecover({
    userId: USER_ID,
    uploadRequestId,
    category: StorageCategory.ATTENDANCE,
    file: makeFile('same-bytes', 'image/jpeg'),
  });

  await assert.rejects(() =>
    service.uploadOrRecover({
      userId: USER_ID,
      uploadRequestId,
      category: StorageCategory.ATTENDANCE,
      file: makeFile('same-bytes', 'image/png'),
    }),
  );
});

// --- Lease boundary semantics (v169 §1) -----------------------------------

test('takeover succeeds once the lease has expired (<=), and generation increments exactly once', async () => {
  const service = makeService({ ATTENDANCE_PHOTO_UPLOAD_LEASE_SECONDS: '0.05' });
  const uploadRequestId = randomUUID();

  // First attempt: force an immediate failure after reservation by using
  // a lease so short it has already expired by the time the SECOND call
  // begins, simulating an abandoned worker without actually crashing one.
  const firstToken = randomUUID();
  await dataSource.query(
    `INSERT INTO hr.attendance_photo_uploads (user_id, upload_request_id, storage_key, content_sha256, mime_type, owner_token, lease_generation, lease_expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, 1, clock_timestamp() - interval '1 second')`,
    [USER_ID, uploadRequestId, `attendance/${USER_ID}/2026-11-06/${uploadRequestId}.jpg`, require('crypto').createHash('sha256').update('bytes').digest('hex'), 'image/jpeg', firstToken],
  );

  const result = await service.uploadOrRecover({
    userId: USER_ID,
    uploadRequestId,
    category: StorageCategory.ATTENDANCE,
    file: makeFile('bytes'),
  });

  const rows = await dataSource.query('SELECT lease_generation, status, owner_token FROM hr.attendance_photo_uploads WHERE upload_request_id = $1', [uploadRequestId]);
  assert.equal(rows[0].lease_generation, 2, 'exactly one takeover must have incremented the generation from 1 to 2');
  assert.equal(rows[0].status, 'completed');
  assert.notEqual(rows[0].owner_token, firstToken);
  assert.ok(result.storageKey);
});

test('a stale (expired-generation) renewal or completion attempt can never succeed -- verified directly against the SQL', async () => {
  const uploadRequestId = randomUUID();
  const storageKey = `attendance/${USER_ID}/2026-11-06/${uploadRequestId}.jpg`;
  const hash = require('crypto').createHash('sha256').update('bytes').digest('hex');
  const staleToken = randomUUID();

  await dataSource.query(
    `INSERT INTO hr.attendance_photo_uploads (user_id, upload_request_id, storage_key, content_sha256, mime_type, owner_token, lease_generation, lease_expires_at)
     VALUES ($1, $2, $3, $4, 'image/jpeg', $5, 1, clock_timestamp() + interval '1 minute')`,
    [USER_ID, uploadRequestId, storageKey, hash, staleToken],
  );

  // Someone else takes over (generation becomes 2).
  await dataSource.query(
    `UPDATE hr.attendance_photo_uploads SET owner_token = $3, lease_generation = lease_generation + 1, lease_expires_at = clock_timestamp() + interval '1 minute'
     WHERE user_id = $1 AND upload_request_id = $2 AND status = 'reserved' AND lease_expires_at <= clock_timestamp()`,
    [USER_ID, uploadRequestId, randomUUID()],
  ).catch(() => undefined); // this WHERE clause won't match (lease not expired) -- directly force the generation bump instead:
  await dataSource.query(`UPDATE hr.attendance_photo_uploads SET lease_generation = 2 WHERE upload_request_id = $1`, [uploadRequestId]);

  // claude_prompt.txt (v170): TypeORM's postgres driver returns
  // `UPDATE ... RETURNING *` as a tuple [rows[], affectedCount] -- NOT a
  // flat rows array (confirmed empirically this round, see the service's
  // own comment on `takeover`/`renew`/`tryComplete`). Destructured
  // correctly in every raw query below.

  // The ORIGINAL (now-stale) generation-1 completion attempt must fail.
  const [completeAttemptRows] = await dataSource.query(
    `UPDATE hr.attendance_photo_uploads SET status = 'completed', completed_at = clock_timestamp()
     WHERE user_id = $1 AND upload_request_id = $2 AND owner_token = $3 AND lease_generation = 1 AND status = 'reserved' AND lease_expires_at > clock_timestamp()
     RETURNING *`,
    [USER_ID, uploadRequestId, staleToken],
  );
  assert.equal(completeAttemptRows.length, 0, 'a stale generation must never be able to mark completion');

  const [renewAttemptRows] = await dataSource.query(
    `UPDATE hr.attendance_photo_uploads SET lease_expires_at = clock_timestamp() + interval '1 minute'
     WHERE user_id = $1 AND upload_request_id = $2 AND owner_token = $3 AND lease_generation = 1 AND status = 'reserved' AND lease_expires_at > clock_timestamp()
     RETURNING *`,
    [USER_ID, uploadRequestId, staleToken],
  );
  assert.equal(renewAttemptRows.length, 0, 'a stale generation must never be able to renew either');
});

test('renewal fails once the lease has expired, even if nobody has taken over yet (v168 correction)', async () => {
  const uploadRequestId = randomUUID();
  const storageKey = `attendance/${USER_ID}/2026-11-06/${uploadRequestId}.jpg`;
  const hash = require('crypto').createHash('sha256').update('bytes').digest('hex');
  const ownerToken = randomUUID();

  await dataSource.query(
    `INSERT INTO hr.attendance_photo_uploads (user_id, upload_request_id, storage_key, content_sha256, mime_type, owner_token, lease_generation, lease_expires_at)
     VALUES ($1, $2, $3, $4, 'image/jpeg', $5, 1, clock_timestamp() - interval '1 second')`,
    [USER_ID, uploadRequestId, storageKey, hash, ownerToken],
  );

  const [renewAttemptRows] = await dataSource.query(
    `UPDATE hr.attendance_photo_uploads SET lease_expires_at = clock_timestamp() + interval '1 minute'
     WHERE user_id = $1 AND upload_request_id = $2 AND owner_token = $3 AND lease_generation = 1 AND status = 'reserved' AND lease_expires_at > clock_timestamp()
     RETURNING *`,
    [USER_ID, uploadRequestId, ownerToken],
  );
  assert.equal(renewAttemptRows.length, 0, 'an already-expired lease must never be renewable, regardless of whether a takeover has happened');
});

test('concurrent takeover attempts against the same expired lease: exactly one succeeds', async () => {
  const uploadRequestId = randomUUID();
  const storageKey = `attendance/${USER_ID}/2026-11-06/${uploadRequestId}.jpg`;
  const hash = require('crypto').createHash('sha256').update('bytes').digest('hex');

  await dataSource.query(
    `INSERT INTO hr.attendance_photo_uploads (user_id, upload_request_id, storage_key, content_sha256, mime_type, owner_token, lease_generation, lease_expires_at)
     VALUES ($1, $2, $3, $4, 'image/jpeg', $5, 1, clock_timestamp() - interval '1 second')`,
    [USER_ID, uploadRequestId, storageKey, hash, randomUUID()],
  );

  const attemptTakeover = (token: string) =>
    dataSource.query(
      `UPDATE hr.attendance_photo_uploads SET owner_token = $3, lease_generation = lease_generation + 1, lease_expires_at = clock_timestamp() + interval '1 minute'
       WHERE user_id = $1 AND upload_request_id = $2 AND status = 'reserved' AND lease_expires_at <= clock_timestamp()
       RETURNING *`,
      [USER_ID, uploadRequestId, token],
    );

  const [[rowsA], [rowsB]] = await Promise.all([attemptTakeover(randomUUID()), attemptTakeover(randomUUID())]);
  const successes = [rowsA.length, rowsB.length].filter((n) => n === 1);
  assert.equal(successes.length, 1, 'exactly one of two concurrent takeover attempts must succeed');

  const final = await dataSource.query('SELECT lease_generation FROM hr.attendance_photo_uploads WHERE upload_request_id = $1', [uploadRequestId]);
  assert.equal(final[0].lease_generation, 2, 'generation must have incremented exactly once, not twice');
});

// --- EEXIST recovery (v167/v168/v169 state machine) -----------------------

test('EEXIST recovery: a worker that finds an already-published, hash-matching file completes the reservation itself once it holds current ownership', async () => {
  const uploadRequestId = randomUUID();
  const file = makeFile('already-there');
  const storageKey = `attendance/${USER_ID}/2026-11-06/${uploadRequestId}.jpg`;
  const hash = require('crypto').createHash('sha256').update('already-there').digest('hex');

  // Simulate "worker B published and crashed before completing": the
  // final file genuinely exists, but status is still 'reserved'.
  await storageService.publishIfAbsent(storageKey, file.buffer, { uploadRequestId, leaseGeneration: 1 });
  await dataSource.query(
    `INSERT INTO hr.attendance_photo_uploads (user_id, upload_request_id, storage_key, content_sha256, mime_type, owner_token, lease_generation, lease_expires_at)
     VALUES ($1, $2, $3, $4, 'image/jpeg', $5, 1, clock_timestamp() - interval '1 second')`,
    [USER_ID, uploadRequestId, storageKey, hash, randomUUID()],
  );

  const service = makeService();
  const result = await service.uploadOrRecover({ userId: USER_ID, uploadRequestId, category: StorageCategory.ATTENDANCE, file });

  assert.equal(result.storageKey, storageKey);
  const rows = await dataSource.query('SELECT status, lease_generation FROM hr.attendance_photo_uploads WHERE upload_request_id = $1', [uploadRequestId]);
  assert.equal(rows[0].status, 'completed');
  assert.equal(rows[0].lease_generation, 2, 'the recovering worker took over (generation 2) before completing');

  // The file content must be exactly what was already there -- never
  // rewritten by the recovering worker.
  const readBack = await storageService.read(storageKey);
  assert.equal(readBack?.toString(), 'already-there');
});

test('EEXIST recovery: an existing final file whose hash does NOT match the reservation is never deleted, overwritten, or completed', async () => {
  const uploadRequestId = randomUUID();
  const storageKey = `attendance/${USER_ID}/2026-11-06/${uploadRequestId}.jpg`;
  const expectedHash = require('crypto').createHash('sha256').update('expected-content').digest('hex');

  // The actual file on disk is DIFFERENT from what the (hypothetical,
  // anomalous) reservation expects.
  await storageService.publishIfAbsent(storageKey, Buffer.from('wrong-content'), { uploadRequestId, leaseGeneration: 1 });
  await dataSource.query(
    `INSERT INTO hr.attendance_photo_uploads (user_id, upload_request_id, storage_key, content_sha256, mime_type, owner_token, lease_generation, lease_expires_at)
     VALUES ($1, $2, $3, $4, 'image/jpeg', $5, 1, clock_timestamp() - interval '1 second')`,
    [USER_ID, uploadRequestId, storageKey, expectedHash, randomUUID()],
  );

  const service = makeService();
  await assert.rejects(() =>
    service.uploadOrRecover({ userId: USER_ID, uploadRequestId, category: StorageCategory.ATTENDANCE, file: makeFile('expected-content') }),
  );

  const readBack = await storageService.read(storageKey);
  assert.equal(readBack?.toString(), 'wrong-content', 'the mismatched file must be left exactly as found, never deleted or overwritten');
  const rows = await dataSource.query('SELECT status FROM hr.attendance_photo_uploads WHERE upload_request_id = $1', [uploadRequestId]);
  assert.equal(rows[0].status, 'reserved', 'must never be marked completed when the file does not match');
});

test('lease held by another, unexpired, uncompleted worker: bounded wait eventually returns a retryable error', async () => {
  const uploadRequestId = randomUUID();
  const storageKey = `attendance/${USER_ID}/2026-11-06/${uploadRequestId}.jpg`;
  const file = makeFile('bytes');
  const hash = require('crypto').createHash('sha256').update('bytes').digest('hex');

  await dataSource.query(
    `INSERT INTO hr.attendance_photo_uploads (user_id, upload_request_id, storage_key, content_sha256, mime_type, owner_token, lease_generation, lease_expires_at)
     VALUES ($1, $2, $3, $4, 'image/jpeg', $5, 1, clock_timestamp() + interval '1 minute')`,
    [USER_ID, uploadRequestId, storageKey, hash, randomUUID()],
  );

  const service = makeService({
    ATTENDANCE_PHOTO_UPLOAD_EEXIST_POLL_INTERVAL_MS: '20',
    ATTENDANCE_PHOTO_UPLOAD_EEXIST_MAX_WAIT_MS: '80',
  });

  await assert.rejects(
    () => service.uploadOrRecover({ userId: USER_ID, uploadRequestId, category: StorageCategory.ATTENDANCE, file }),
    (err: unknown) => {
      assert.match((err as Error).message, /already in progress/);
      return true;
    },
  );
});

test('lease held by another worker who completes it DURING the bounded wait: the waiting request observes and returns the completed result', async () => {
  const uploadRequestId = randomUUID();
  const storageKey = `attendance/${USER_ID}/2026-11-06/${uploadRequestId}.jpg`;
  const file = makeFile('bytes');
  const hash = require('crypto').createHash('sha256').update('bytes').digest('hex');
  const otherToken = randomUUID();

  await dataSource.query(
    `INSERT INTO hr.attendance_photo_uploads (user_id, upload_request_id, storage_key, content_sha256, mime_type, owner_token, lease_generation, lease_expires_at)
     VALUES ($1, $2, $3, $4, 'image/jpeg', $5, 1, clock_timestamp() + interval '1 minute')`,
    [USER_ID, uploadRequestId, storageKey, hash, otherToken],
  );

  // The "other worker" completes it shortly after the waiting request
  // starts polling.
  setTimeout(() => {
    void dataSource.query(
      `UPDATE hr.attendance_photo_uploads SET status = 'completed', completed_at = clock_timestamp() WHERE upload_request_id = $1`,
      [uploadRequestId],
    );
  }, 40);

  const service = makeService({
    ATTENDANCE_PHOTO_UPLOAD_EEXIST_POLL_INTERVAL_MS: '20',
    ATTENDANCE_PHOTO_UPLOAD_EEXIST_MAX_WAIT_MS: '2000',
  });

  const result = await service.uploadOrRecover({ userId: USER_ID, uploadRequestId, category: StorageCategory.ATTENDANCE, file });
  assert.equal(result.storageKey, storageKey);
});

// --- Renewal (v169 §5) -----------------------------------------------------

test('a reservation close to its lease expiry is renewed before publishing, rather than racing its own expiry', async () => {
  const service = makeService({
    ATTENDANCE_PHOTO_UPLOAD_LEASE_SECONDS: '1',
    ATTENDANCE_PHOTO_UPLOAD_RENEWAL_THRESHOLD_FRACTION: '0.99',
  });
  const uploadRequestId = randomUUID();

  const result = await service.uploadOrRecover({
    userId: USER_ID,
    uploadRequestId,
    category: StorageCategory.ATTENDANCE,
    file: makeFile('bytes'),
  });

  assert.ok(result.storageKey);
  const rows = await dataSource.query('SELECT status FROM hr.attendance_photo_uploads WHERE upload_request_id = $1', [uploadRequestId]);
  assert.equal(rows[0].status, 'completed', 'the renewal-threshold path must still reach completion successfully');
});

// --- Immutability (v167/v168, enforced by the trigger) ---------------------

test('the immutability trigger rejects a direct attempt to change content_sha256 after reservation', async () => {
  const uploadRequestId = randomUUID();
  await dataSource.query(
    `INSERT INTO hr.attendance_photo_uploads (user_id, upload_request_id, storage_key, content_sha256, mime_type, owner_token, lease_generation, lease_expires_at)
     VALUES ($1, $2, 'attendance/x/2026-01-01/x.jpg', $3, 'image/jpeg', $4, 1, clock_timestamp() + interval '1 minute')`,
    [USER_ID, uploadRequestId, 'a'.repeat(64), randomUUID()],
  );

  await assert.rejects(
    () => dataSource.query(`UPDATE hr.attendance_photo_uploads SET content_sha256 = $2 WHERE upload_request_id = $1`, [uploadRequestId, 'b'.repeat(64)]),
    /immutable/,
  );
});

test('the immutability trigger rejects a direct attempt to change storage_key or mime_type after reservation', async () => {
  const uploadRequestId = randomUUID();
  await dataSource.query(
    `INSERT INTO hr.attendance_photo_uploads (user_id, upload_request_id, storage_key, content_sha256, mime_type, owner_token, lease_generation, lease_expires_at)
     VALUES ($1, $2, 'attendance/x/2026-01-01/x.jpg', $3, 'image/jpeg', $4, 1, clock_timestamp() + interval '1 minute')`,
    [USER_ID, uploadRequestId, 'a'.repeat(64), randomUUID()],
  );

  await assert.rejects(
    () => dataSource.query(`UPDATE hr.attendance_photo_uploads SET storage_key = 'attendance/x/2026-01-01/different.jpg' WHERE upload_request_id = $1`, [uploadRequestId]),
    /immutable/,
  );
  await assert.rejects(
    () => dataSource.query(`UPDATE hr.attendance_photo_uploads SET mime_type = 'image/png' WHERE upload_request_id = $1`, [uploadRequestId]),
    /immutable/,
  );
});
