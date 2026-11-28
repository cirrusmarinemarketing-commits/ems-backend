"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const crypto_1 = require("crypto");
const pg_1 = require("pg");
const typeorm_1 = require("typeorm");
const attendance_photo_upload_cleanup_service_1 = require("./attendance-photo-upload-cleanup.service");
const attendance_photo_upload_config_1 = require("./attendance-photo-upload.config");
const local_disk_storage_provider_1 = require("./local-disk-storage.provider");
const storage_service_1 = require("./storage.service");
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
const SCRATCH_DB = `cirrus_test_v170cleanup_${(0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 12)}`;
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
let dataSource;
let scratchDir;
let previousRoot;
let storageService;
function makeConfig(overrides = {}) {
    const configService = { get: (key) => overrides[key] };
    return new attendance_photo_upload_config_1.AttendancePhotoUploadConfig(configService);
}
function makeCleanupService(overrides = {}) {
    return new attendance_photo_upload_cleanup_service_1.AttendancePhotoUploadCleanupService(dataSource, storageService, makeConfig(overrides));
}
const USER_ID = '11111111-1111-1111-1111-111111111111';
async function insertRow(opts) {
    const hash = (0, crypto_1.createHash)('sha256').update('x').digest('hex');
    await dataSource.query(`INSERT INTO hr.attendance_photo_uploads (user_id, upload_request_id, storage_key, content_sha256, mime_type, status, owner_token, lease_generation, lease_expires_at, completed_at)
     VALUES ($1, $2, $3, $4, 'image/jpeg', $5, $6, $7, clock_timestamp() + ($8)::interval, CASE WHEN $5 = 'completed' THEN clock_timestamp() ELSE NULL END)`, [
        USER_ID,
        opts.uploadRequestId,
        `attendance/${USER_ID}/2026-11-06/${opts.uploadRequestId}.jpg`,
        hash,
        opts.status ?? 'reserved',
        (0, crypto_1.randomUUID)(),
        opts.leaseGeneration ?? 1,
        opts.leaseExpiresAtInterval ?? '1 minute',
    ]);
}
function writeTempFile(uploadRequestId, generation) {
    const dir = path.join(scratchDir, 'attendance', USER_ID, '2026-11-06');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${uploadRequestId}.g${generation}.${(0, crypto_1.randomUUID)()}.tmp`);
    fs.writeFileSync(file, 'leftover');
    return file;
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
        await schema.query(SCHEMA_SQL);
    }
    finally {
        await schema.end();
    }
    dataSource = new typeorm_1.DataSource({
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
(0, node_test_1.after)(async () => {
    await dataSource.destroy().catch(() => undefined);
    const admin = new pg_1.Client({ ...connectionBase, database: process.env.DB_DATABASE });
    await admin.connect();
    try {
        await admin.query(`DROP DATABASE IF EXISTS "${SCRATCH_DB}"`);
    }
    finally {
        await admin.end();
    }
});
(0, node_test_1.beforeEach)(async () => {
    await dataSource.query('TRUNCATE hr.attendance_photo_uploads');
    scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendance-photo-upload-cleanup-'));
    previousRoot = process.env.STORAGE_LOCAL_ROOT;
    process.env.STORAGE_LOCAL_ROOT = scratchDir;
    storageService = new storage_service_1.StorageService(new local_disk_storage_provider_1.LocalDiskStorageProvider());
});
(0, node_test_1.afterEach)(() => {
    if (previousRoot === undefined)
        delete process.env.STORAGE_LOCAL_ROOT;
    else
        process.env.STORAGE_LOCAL_ROOT = previousRoot;
    fs.rmSync(scratchDir, { recursive: true, force: true });
});
(0, node_test_1.test)('a temp file with no reservation row at all is deleted (fully orphaned)', async () => {
    const file = writeTempFile((0, crypto_1.randomUUID)(), 1);
    const service = makeCleanupService();
    const summary = await service.cleanup();
    strict_1.default.equal(summary.deleted, 1);
    strict_1.default.equal(fs.existsSync(file), false);
});
(0, node_test_1.test)('a temp file whose reservation is completed is deleted regardless of its embedded generation', async () => {
    const uploadRequestId = (0, crypto_1.randomUUID)();
    await insertRow({ uploadRequestId, status: 'completed', leaseGeneration: 5 });
    const file = writeTempFile(uploadRequestId, 1); // embedded generation 1, row is at generation 5 AND completed
    const service = makeCleanupService();
    const summary = await service.cleanup();
    strict_1.default.equal(summary.deleted, 1);
    strict_1.default.equal(fs.existsSync(file), false);
});
(0, node_test_1.test)('a temp file whose embedded generation is strictly behind the row\'s current generation is deleted immediately, no grace period needed', async () => {
    const uploadRequestId = (0, crypto_1.randomUUID)();
    await insertRow({ uploadRequestId, status: 'reserved', leaseGeneration: 2, leaseExpiresAtInterval: '1 minute' }); // current gen=2, lease NOT expired
    const file = writeTempFile(uploadRequestId, 1); // embedded generation 1 -- strictly behind
    const service = makeCleanupService({ ATTENDANCE_PHOTO_UPLOAD_CLEANUP_SAFETY_MARGIN_SECONDS: '999999' }); // huge margin -- must not matter for this branch
    const summary = await service.cleanup();
    strict_1.default.equal(summary.deleted, 1, 'a strictly-older generation must be eligible immediately, independent of any grace period');
    strict_1.default.equal(fs.existsSync(file), false);
});
(0, node_test_1.test)('a temp file matching the CURRENT generation is NOT deleted before its lease + grace period has elapsed', async () => {
    const uploadRequestId = (0, crypto_1.randomUUID)();
    await insertRow({ uploadRequestId, status: 'reserved', leaseGeneration: 1, leaseExpiresAtInterval: '-1 second' }); // lease just expired
    const file = writeTempFile(uploadRequestId, 1); // embedded generation matches current generation
    const service = makeCleanupService({
        ATTENDANCE_PHOTO_UPLOAD_LEASE_SECONDS: '60',
        ATTENDANCE_PHOTO_UPLOAD_MAX_PROCESSING_SECONDS: '15',
        ATTENDANCE_PHOTO_UPLOAD_CLEANUP_SAFETY_MARGIN_SECONDS: '45',
    });
    const summary = await service.cleanup();
    strict_1.default.equal(summary.deleted, 0, 'the full grace period has not elapsed yet (lease only just expired a second ago)');
    strict_1.default.equal(summary.skipped, 1);
    strict_1.default.equal(fs.existsSync(file), true);
});
(0, node_test_1.test)('a temp file matching the CURRENT generation IS deleted once the full grace period has elapsed', async () => {
    const uploadRequestId = (0, crypto_1.randomUUID)();
    // Lease "expired" long enough ago (relative to a tiny configured grace period) that the full window has passed.
    await insertRow({ uploadRequestId, status: 'reserved', leaseGeneration: 1, leaseExpiresAtInterval: '-10 seconds' });
    const file = writeTempFile(uploadRequestId, 1);
    const service = makeCleanupService({
        ATTENDANCE_PHOTO_UPLOAD_LEASE_SECONDS: '0.001',
        ATTENDANCE_PHOTO_UPLOAD_MAX_PROCESSING_SECONDS: '0.001',
        ATTENDANCE_PHOTO_UPLOAD_CLEANUP_SAFETY_MARGIN_SECONDS: '0.001',
    });
    const summary = await service.cleanup();
    strict_1.default.equal(summary.deleted, 1);
    strict_1.default.equal(fs.existsSync(file), false);
});
(0, node_test_1.test)('a cleanup decision for generation N never targets a different file embedding generation N+1, even when both exist for the same identity', async () => {
    const uploadRequestId = (0, crypto_1.randomUUID)();
    await insertRow({ uploadRequestId, status: 'reserved', leaseGeneration: 2, leaseExpiresAtInterval: '1 minute' });
    const oldFile = writeTempFile(uploadRequestId, 1); // strictly behind current (2) -- eligible
    const newFile = writeTempFile(uploadRequestId, 2); // matches current (2), lease unexpired -- never eligible
    const service = makeCleanupService();
    const summary = await service.cleanup();
    strict_1.default.equal(fs.existsSync(oldFile), false, 'generation 1\'s file must be deleted');
    strict_1.default.equal(fs.existsSync(newFile), true, 'generation 2\'s file must never be deleted while generation 2 is current and unexpired');
    strict_1.default.equal(summary.deleted, 1);
    strict_1.default.equal(summary.skipped, 1);
});
(0, node_test_1.test)('cleanup re-reads the reservation fresh each run -- a file ineligible on one run becomes eligible after the row changes', async () => {
    const uploadRequestId = (0, crypto_1.randomUUID)();
    await insertRow({ uploadRequestId, status: 'reserved', leaseGeneration: 1, leaseExpiresAtInterval: '1 minute' });
    const file = writeTempFile(uploadRequestId, 1);
    const service = makeCleanupService();
    const firstRun = await service.cleanup();
    strict_1.default.equal(firstRun.deleted, 0, 'lease still unexpired -- not yet eligible');
    strict_1.default.equal(fs.existsSync(file), true);
    // The row is now completed (simulating the reservation finishing between cleanup runs).
    await dataSource.query(`UPDATE hr.attendance_photo_uploads SET status = 'completed' WHERE upload_request_id = $1`, [uploadRequestId]);
    const secondRun = await service.cleanup();
    strict_1.default.equal(secondRun.deleted, 1, 'the SAME file must become eligible once the fresh read reflects the new row state');
    strict_1.default.equal(fs.existsSync(file), false);
});
