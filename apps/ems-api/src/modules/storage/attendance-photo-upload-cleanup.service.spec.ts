import 'dotenv/config';
import { test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { randomUUID, createHash } from 'crypto';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { AttendancePhotoUploadCleanupService } from './attendance-photo-upload-cleanup.service';
import { AttendancePhotoUploadConfig } from './attendance-photo-upload.config';
import { LocalDiskStorageProvider } from './local-disk-storage.provider';
import { StorageService } from './storage.service';

// claude_prompt.txt (v170): same scratch-Postgres + scratch-filesystem
// combination as attendance-photo-upload-reservation.service.spec.ts --
// this service's whole point is a freshly-re-read-per-candidate database
// check against real temp files on disk.

const connectionBase = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
};

const SCRATCH_DB = `cirrus_test_v170cleanup_${randomUUID().replace(/-/g, '').slice(0, 12)}`;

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
    completed_at timestamptz
  );
  CREATE UNIQUE INDEX idx_attendance_photo_uploads_identity ON hr.attendance_photo_uploads (user_id, upload_request_id);
`;

let dataSource: DataSource;
let scratchDir: string;
let previousRoot: string | undefined;
let storageService: StorageService;

function makeConfig(overrides: Record<string, string> = {}): AttendancePhotoUploadConfig {
  const configService = { get: (key: string) => overrides[key] } as unknown as ConfigService;
  return new AttendancePhotoUploadConfig(configService);
}

function makeCleanupService(overrides: Record<string, string> = {}): AttendancePhotoUploadCleanupService {
  return new AttendancePhotoUploadCleanupService(dataSource, storageService, makeConfig(overrides));
}

const USER_ID = '11111111-1111-1111-1111-111111111111';

async function insertRow(opts: {
  uploadRequestId: string;
  status?: 'reserved' | 'completed';
  leaseGeneration?: number;
  leaseExpiresAtInterval?: string;
}) {
  const hash = createHash('sha256').update('x').digest('hex');
  await dataSource.query(
    `INSERT INTO hr.attendance_photo_uploads (user_id, upload_request_id, storage_key, content_sha256, mime_type, status, owner_token, lease_generation, lease_expires_at, completed_at)
     VALUES ($1, $2, $3, $4, 'image/jpeg', $5, $6, $7, clock_timestamp() + ($8)::interval, CASE WHEN $5 = 'completed' THEN clock_timestamp() ELSE NULL END)`,
    [
      USER_ID,
      opts.uploadRequestId,
      `attendance/${USER_ID}/2026-11-06/${opts.uploadRequestId}.jpg`,
      hash,
      opts.status ?? 'reserved',
      randomUUID(),
      opts.leaseGeneration ?? 1,
      opts.leaseExpiresAtInterval ?? '1 minute',
    ],
  );
}

function writeTempFile(uploadRequestId: string, generation: number): string {
  const dir = path.join(scratchDir, 'attendance', USER_ID, '2026-11-06');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${uploadRequestId}.g${generation}.${randomUUID()}.tmp`);
  fs.writeFileSync(file, 'leftover');
  return file;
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
  scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendance-photo-upload-cleanup-'));
  previousRoot = process.env.STORAGE_LOCAL_ROOT;
  process.env.STORAGE_LOCAL_ROOT = scratchDir;
  storageService = new StorageService(new LocalDiskStorageProvider());
});

afterEach(() => {
  if (previousRoot === undefined) delete process.env.STORAGE_LOCAL_ROOT;
  else process.env.STORAGE_LOCAL_ROOT = previousRoot;
  fs.rmSync(scratchDir, { recursive: true, force: true });
});

test('a temp file with no reservation row at all is deleted (fully orphaned)', async () => {
  const file = writeTempFile(randomUUID(), 1);
  const service = makeCleanupService();
  const summary = await service.cleanup();
  assert.equal(summary.deleted, 1);
  assert.equal(fs.existsSync(file), false);
});

test('a temp file whose reservation is completed is deleted regardless of its embedded generation', async () => {
  const uploadRequestId = randomUUID();
  await insertRow({ uploadRequestId, status: 'completed', leaseGeneration: 5 });
  const file = writeTempFile(uploadRequestId, 1); // embedded generation 1, row is at generation 5 AND completed
  const service = makeCleanupService();
  const summary = await service.cleanup();
  assert.equal(summary.deleted, 1);
  assert.equal(fs.existsSync(file), false);
});

test('a temp file whose embedded generation is strictly behind the row\'s current generation is deleted immediately, no grace period needed', async () => {
  const uploadRequestId = randomUUID();
  await insertRow({ uploadRequestId, status: 'reserved', leaseGeneration: 2, leaseExpiresAtInterval: '1 minute' }); // current gen=2, lease NOT expired
  const file = writeTempFile(uploadRequestId, 1); // embedded generation 1 -- strictly behind
  const service = makeCleanupService({ ATTENDANCE_PHOTO_UPLOAD_CLEANUP_SAFETY_MARGIN_SECONDS: '999999' }); // huge margin -- must not matter for this branch
  const summary = await service.cleanup();
  assert.equal(summary.deleted, 1, 'a strictly-older generation must be eligible immediately, independent of any grace period');
  assert.equal(fs.existsSync(file), false);
});

test('a temp file matching the CURRENT generation is NOT deleted before its lease + grace period has elapsed', async () => {
  const uploadRequestId = randomUUID();
  await insertRow({ uploadRequestId, status: 'reserved', leaseGeneration: 1, leaseExpiresAtInterval: '-1 second' }); // lease just expired
  const file = writeTempFile(uploadRequestId, 1); // embedded generation matches current generation
  const service = makeCleanupService({
    ATTENDANCE_PHOTO_UPLOAD_LEASE_SECONDS: '60',
    ATTENDANCE_PHOTO_UPLOAD_MAX_PROCESSING_SECONDS: '15',
    ATTENDANCE_PHOTO_UPLOAD_CLEANUP_SAFETY_MARGIN_SECONDS: '45',
  });
  const summary = await service.cleanup();
  assert.equal(summary.deleted, 0, 'the full grace period has not elapsed yet (lease only just expired a second ago)');
  assert.equal(summary.skipped, 1);
  assert.equal(fs.existsSync(file), true);
});

test('a temp file matching the CURRENT generation IS deleted once the full grace period has elapsed', async () => {
  const uploadRequestId = randomUUID();
  // Lease "expired" long enough ago (relative to a tiny configured grace period) that the full window has passed.
  await insertRow({ uploadRequestId, status: 'reserved', leaseGeneration: 1, leaseExpiresAtInterval: '-10 seconds' });
  const file = writeTempFile(uploadRequestId, 1);
  const service = makeCleanupService({
    ATTENDANCE_PHOTO_UPLOAD_LEASE_SECONDS: '0.001',
    ATTENDANCE_PHOTO_UPLOAD_MAX_PROCESSING_SECONDS: '0.001',
    ATTENDANCE_PHOTO_UPLOAD_CLEANUP_SAFETY_MARGIN_SECONDS: '0.001',
  });
  const summary = await service.cleanup();
  assert.equal(summary.deleted, 1);
  assert.equal(fs.existsSync(file), false);
});

test('a cleanup decision for generation N never targets a different file embedding generation N+1, even when both exist for the same identity', async () => {
  const uploadRequestId = randomUUID();
  await insertRow({ uploadRequestId, status: 'reserved', leaseGeneration: 2, leaseExpiresAtInterval: '1 minute' });
  const oldFile = writeTempFile(uploadRequestId, 1); // strictly behind current (2) -- eligible
  const newFile = writeTempFile(uploadRequestId, 2); // matches current (2), lease unexpired -- never eligible

  const service = makeCleanupService();
  const summary = await service.cleanup();

  assert.equal(fs.existsSync(oldFile), false, 'generation 1\'s file must be deleted');
  assert.equal(fs.existsSync(newFile), true, 'generation 2\'s file must never be deleted while generation 2 is current and unexpired');
  assert.equal(summary.deleted, 1);
  assert.equal(summary.skipped, 1);
});

test('cleanup re-reads the reservation fresh each run -- a file ineligible on one run becomes eligible after the row changes', async () => {
  const uploadRequestId = randomUUID();
  await insertRow({ uploadRequestId, status: 'reserved', leaseGeneration: 1, leaseExpiresAtInterval: '1 minute' });
  const file = writeTempFile(uploadRequestId, 1);

  const service = makeCleanupService();
  const firstRun = await service.cleanup();
  assert.equal(firstRun.deleted, 0, 'lease still unexpired -- not yet eligible');
  assert.equal(fs.existsSync(file), true);

  // The row is now completed (simulating the reservation finishing between cleanup runs).
  await dataSource.query(`UPDATE hr.attendance_photo_uploads SET status = 'completed' WHERE upload_request_id = $1`, [uploadRequestId]);

  const secondRun = await service.cleanup();
  assert.equal(secondRun.deleted, 1, 'the SAME file must become eligible once the fresh read reflects the new row state');
  assert.equal(fs.existsSync(file), false);
});
