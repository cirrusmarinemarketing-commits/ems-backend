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
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const crypto_1 = require("crypto");
const local_disk_storage_provider_1 = require("./local-disk-storage.provider");
// claude_prompt.txt (v170 -- Backend Attendance Photo Upload Idempotency
// Implementation): same scratch-temp-directory convention this repo
// already uses for filesystem-touching tests (see device-scans/
// device-receiver.spec.ts's own fs.mkdtempSync(path.join(os.tmpdir(), ...))
// pattern) -- a real, disposable local directory, never the real
// storage-data root or anything STORAGE_LOCAL_ROOT might point to in any
// actual deployment. `STORAGE_LOCAL_ROOT` is set to this scratch directory
// only for the duration of each test and restored afterward.
let scratchDir;
let previousRoot;
let provider;
(0, node_test_1.beforeEach)(() => {
    scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendance-photo-upload-'));
    previousRoot = process.env.STORAGE_LOCAL_ROOT;
    process.env.STORAGE_LOCAL_ROOT = scratchDir;
    provider = new local_disk_storage_provider_1.LocalDiskStorageProvider();
});
(0, node_test_1.afterEach)(() => {
    if (previousRoot === undefined) {
        delete process.env.STORAGE_LOCAL_ROOT;
    }
    else {
        process.env.STORAGE_LOCAL_ROOT = previousRoot;
    }
    fs.rmSync(scratchDir, { recursive: true, force: true });
});
const KEY = 'attendance/11111111-1111-1111-1111-111111111111/2026-11-06/x.jpg';
// --- publishIfAbsent ----------------------------------------------------
(0, node_test_1.test)('publishIfAbsent: a fresh key is published and its content matches exactly', async () => {
    const result = await provider.publishIfAbsent(KEY, Buffer.from('hello'), { uploadRequestId: (0, crypto_1.randomUUID)(), leaseGeneration: 1 });
    strict_1.default.equal(result, 'published');
    const read = await provider.read(KEY);
    strict_1.default.equal(read?.toString(), 'hello');
});
(0, node_test_1.test)('publishIfAbsent: the temp file is removed after a successful publish', async () => {
    const identity = { uploadRequestId: (0, crypto_1.randomUUID)(), leaseGeneration: 1 };
    await provider.publishIfAbsent(KEY, Buffer.from('hello'), identity);
    const dir = path.join(scratchDir, 'attendance', '11111111-1111-1111-1111-111111111111', '2026-11-06');
    const leftover = fs.readdirSync(dir).filter((f) => f.endsWith('.tmp'));
    strict_1.default.deepEqual(leftover, [], 'no .tmp file should remain after a successful publish');
});
(0, node_test_1.test)('publishIfAbsent: a second call for the same key never overwrites -- returns conflict and leaves the original content untouched', async () => {
    const identity1 = { uploadRequestId: (0, crypto_1.randomUUID)(), leaseGeneration: 1 };
    const identity2 = { uploadRequestId: (0, crypto_1.randomUUID)(), leaseGeneration: 1 };
    const first = await provider.publishIfAbsent(KEY, Buffer.from('original'), identity1);
    strict_1.default.equal(first, 'published');
    const second = await provider.publishIfAbsent(KEY, Buffer.from('DIFFERENT CONTENT'), identity2);
    strict_1.default.equal(second, 'conflict');
    const read = await provider.read(KEY);
    strict_1.default.equal(read?.toString(), 'original', 'the original content must never be overwritten by a losing publish attempt');
});
(0, node_test_1.test)('publishIfAbsent: a losing attempt\'s own temp file is cleaned up (not left behind as an orphan)', async () => {
    await provider.publishIfAbsent(KEY, Buffer.from('original'), { uploadRequestId: (0, crypto_1.randomUUID)(), leaseGeneration: 1 });
    const loserIdentity = { uploadRequestId: (0, crypto_1.randomUUID)(), leaseGeneration: 1 };
    await provider.publishIfAbsent(KEY, Buffer.from('loser'), loserIdentity);
    const dir = path.join(scratchDir, 'attendance', '11111111-1111-1111-1111-111111111111', '2026-11-06');
    const leftover = fs.readdirSync(dir).filter((f) => f.endsWith('.tmp'));
    strict_1.default.deepEqual(leftover, []);
});
(0, node_test_1.test)('publishIfAbsent: concurrent publishes for the same key -- exactly one wins, the loser gets conflict, no corruption', async () => {
    const identityA = { uploadRequestId: (0, crypto_1.randomUUID)(), leaseGeneration: 1 };
    const identityB = { uploadRequestId: (0, crypto_1.randomUUID)(), leaseGeneration: 2 };
    const [resultA, resultB] = await Promise.all([
        provider.publishIfAbsent(KEY, Buffer.from('content-A'), identityA),
        provider.publishIfAbsent(KEY, Buffer.from('content-B'), identityB),
    ]);
    const results = [resultA, resultB].sort();
    strict_1.default.deepEqual(results, ['conflict', 'published']);
    const read = await provider.read(KEY);
    const content = read?.toString();
    strict_1.default.ok(content === 'content-A' || content === 'content-B', 'the final content must be exactly one of the two attempts, never a mix');
});
// --- cleanupTempArtifacts -------------------------------------------------
(0, node_test_1.test)('cleanupTempArtifacts: a well-formed temp artifact is discovered, parsed, and deleted when eligible', async () => {
    const uploadRequestId = (0, crypto_1.randomUUID)();
    const dir = path.join(scratchDir, 'attendance', '22222222-2222-2222-2222-222222222222', '2026-11-06');
    fs.mkdirSync(dir, { recursive: true });
    const tempFile = path.join(dir, `${uploadRequestId}.g3.${(0, crypto_1.randomUUID)()}.tmp`);
    fs.writeFileSync(tempFile, 'leftover');
    const seen = [];
    const summary = await provider.cleanupTempArtifacts(async (identity) => {
        seen.push(identity);
        return true;
    });
    strict_1.default.deepEqual(seen, [{ uploadRequestId, leaseGeneration: 3 }]);
    strict_1.default.equal(summary.scanned, 1);
    strict_1.default.equal(summary.deleted, 1);
    strict_1.default.equal(fs.existsSync(tempFile), false);
});
(0, node_test_1.test)('cleanupTempArtifacts: isEligible returning false leaves the file untouched', async () => {
    const uploadRequestId = (0, crypto_1.randomUUID)();
    const dir = path.join(scratchDir, 'attendance', '22222222-2222-2222-2222-222222222222', '2026-11-06');
    fs.mkdirSync(dir, { recursive: true });
    const tempFile = path.join(dir, `${uploadRequestId}.g1.${(0, crypto_1.randomUUID)()}.tmp`);
    fs.writeFileSync(tempFile, 'still needed');
    const summary = await provider.cleanupTempArtifacts(async () => false);
    strict_1.default.equal(summary.scanned, 1);
    strict_1.default.equal(summary.deleted, 0);
    strict_1.default.equal(summary.skipped, 1);
    strict_1.default.equal(fs.existsSync(tempFile), true);
});
(0, node_test_1.test)('cleanupTempArtifacts: a malformed/unrecognized filename is left completely untouched and never passed to isEligible', async () => {
    const dir = path.join(scratchDir, 'attendance', '22222222-2222-2222-2222-222222222222', '2026-11-06');
    fs.mkdirSync(dir, { recursive: true });
    const strangeFile = path.join(dir, 'not-a-recognized-temp-file.tmp');
    fs.writeFileSync(strangeFile, 'mystery');
    const finalFile = path.join(dir, 'abc.jpg');
    fs.writeFileSync(finalFile, 'a real published file');
    let calls = 0;
    const summary = await provider.cleanupTempArtifacts(async () => {
        calls++;
        return true;
    });
    strict_1.default.equal(calls, 0, 'isEligible must never be called for a filename that does not match the exact expected pattern');
    strict_1.default.equal(summary.scanned, 0);
    strict_1.default.equal(fs.existsSync(strangeFile), true);
    strict_1.default.equal(fs.existsSync(finalFile), true);
});
(0, node_test_1.test)('cleanupTempArtifacts: an empty/nonexistent storage root is a no-op, not an error', async () => {
    fs.rmSync(scratchDir, { recursive: true, force: true });
    const summary = await provider.cleanupTempArtifacts(async () => true);
    strict_1.default.deepEqual(summary, { scanned: 0, deleted: 0, skipped: 0 });
});
(0, node_test_1.test)('cleanupTempArtifacts: a cleanup decision for one generation never targets a different file embedding a different generation', async () => {
    const uploadRequestId = (0, crypto_1.randomUUID)();
    const dir = path.join(scratchDir, 'attendance', '22222222-2222-2222-2222-222222222222', '2026-11-06');
    fs.mkdirSync(dir, { recursive: true });
    const oldGenFile = path.join(dir, `${uploadRequestId}.g1.${(0, crypto_1.randomUUID)()}.tmp`);
    const newGenFile = path.join(dir, `${uploadRequestId}.g2.${(0, crypto_1.randomUUID)()}.tmp`);
    fs.writeFileSync(oldGenFile, 'old');
    fs.writeFileSync(newGenFile, 'new');
    // Eligible only for generation 1 (simulating "current generation is 2,
    // generation 1 is strictly behind and safe; generation 2 is current and
    // not yet past its grace period").
    const summary = await provider.cleanupTempArtifacts(async (identity) => identity.leaseGeneration === 1);
    strict_1.default.equal(fs.existsSync(oldGenFile), false, 'generation 1\'s file must be deleted');
    strict_1.default.equal(fs.existsSync(newGenFile), true, 'generation 2\'s file must never be touched by a decision scoped to generation 1');
    strict_1.default.equal(summary.deleted, 1);
    strict_1.default.equal(summary.skipped, 1);
});
