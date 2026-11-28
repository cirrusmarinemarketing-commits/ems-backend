import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { LocalDiskStorageProvider } from './local-disk-storage.provider';

// claude_prompt.txt (v170 -- Backend Attendance Photo Upload Idempotency
// Implementation): same scratch-temp-directory convention this repo
// already uses for filesystem-touching tests (see device-scans/
// device-receiver.spec.ts's own fs.mkdtempSync(path.join(os.tmpdir(), ...))
// pattern) -- a real, disposable local directory, never the real
// storage-data root or anything STORAGE_LOCAL_ROOT might point to in any
// actual deployment. `STORAGE_LOCAL_ROOT` is set to this scratch directory
// only for the duration of each test and restored afterward.

let scratchDir: string;
let previousRoot: string | undefined;
let provider: LocalDiskStorageProvider;

beforeEach(() => {
  scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendance-photo-upload-'));
  previousRoot = process.env.STORAGE_LOCAL_ROOT;
  process.env.STORAGE_LOCAL_ROOT = scratchDir;
  provider = new LocalDiskStorageProvider();
});

afterEach(() => {
  if (previousRoot === undefined) {
    delete process.env.STORAGE_LOCAL_ROOT;
  } else {
    process.env.STORAGE_LOCAL_ROOT = previousRoot;
  }
  fs.rmSync(scratchDir, { recursive: true, force: true });
});

const KEY = 'attendance/11111111-1111-1111-1111-111111111111/2026-11-06/x.jpg';

// --- publishIfAbsent ----------------------------------------------------

test('publishIfAbsent: a fresh key is published and its content matches exactly', async () => {
  const result = await provider.publishIfAbsent(KEY, Buffer.from('hello'), { uploadRequestId: randomUUID(), leaseGeneration: 1 });
  assert.equal(result, 'published');
  const read = await provider.read(KEY);
  assert.equal(read?.toString(), 'hello');
});

test('publishIfAbsent: the temp file is removed after a successful publish', async () => {
  const identity = { uploadRequestId: randomUUID(), leaseGeneration: 1 };
  await provider.publishIfAbsent(KEY, Buffer.from('hello'), identity);
  const dir = path.join(scratchDir, 'attendance', '11111111-1111-1111-1111-111111111111', '2026-11-06');
  const leftover = fs.readdirSync(dir).filter((f) => f.endsWith('.tmp'));
  assert.deepEqual(leftover, [], 'no .tmp file should remain after a successful publish');
});

test('publishIfAbsent: a second call for the same key never overwrites -- returns conflict and leaves the original content untouched', async () => {
  const identity1 = { uploadRequestId: randomUUID(), leaseGeneration: 1 };
  const identity2 = { uploadRequestId: randomUUID(), leaseGeneration: 1 };
  const first = await provider.publishIfAbsent(KEY, Buffer.from('original'), identity1);
  assert.equal(first, 'published');

  const second = await provider.publishIfAbsent(KEY, Buffer.from('DIFFERENT CONTENT'), identity2);
  assert.equal(second, 'conflict');

  const read = await provider.read(KEY);
  assert.equal(read?.toString(), 'original', 'the original content must never be overwritten by a losing publish attempt');
});

test('publishIfAbsent: a losing attempt\'s own temp file is cleaned up (not left behind as an orphan)', async () => {
  await provider.publishIfAbsent(KEY, Buffer.from('original'), { uploadRequestId: randomUUID(), leaseGeneration: 1 });
  const loserIdentity = { uploadRequestId: randomUUID(), leaseGeneration: 1 };
  await provider.publishIfAbsent(KEY, Buffer.from('loser'), loserIdentity);

  const dir = path.join(scratchDir, 'attendance', '11111111-1111-1111-1111-111111111111', '2026-11-06');
  const leftover = fs.readdirSync(dir).filter((f) => f.endsWith('.tmp'));
  assert.deepEqual(leftover, []);
});

test('publishIfAbsent: concurrent publishes for the same key -- exactly one wins, the loser gets conflict, no corruption', async () => {
  const identityA = { uploadRequestId: randomUUID(), leaseGeneration: 1 };
  const identityB = { uploadRequestId: randomUUID(), leaseGeneration: 2 };

  const [resultA, resultB] = await Promise.all([
    provider.publishIfAbsent(KEY, Buffer.from('content-A'), identityA),
    provider.publishIfAbsent(KEY, Buffer.from('content-B'), identityB),
  ]);

  const results = [resultA, resultB].sort();
  assert.deepEqual(results, ['conflict', 'published']);

  const read = await provider.read(KEY);
  const content = read?.toString();
  assert.ok(content === 'content-A' || content === 'content-B', 'the final content must be exactly one of the two attempts, never a mix');
});

// --- cleanupTempArtifacts -------------------------------------------------

test('cleanupTempArtifacts: a well-formed temp artifact is discovered, parsed, and deleted when eligible', async () => {
  const uploadRequestId = randomUUID();
  const dir = path.join(scratchDir, 'attendance', '22222222-2222-2222-2222-222222222222', '2026-11-06');
  fs.mkdirSync(dir, { recursive: true });
  const tempFile = path.join(dir, `${uploadRequestId}.g3.${randomUUID()}.tmp`);
  fs.writeFileSync(tempFile, 'leftover');

  const seen: { uploadRequestId: string; leaseGeneration: number }[] = [];
  const summary = await provider.cleanupTempArtifacts(async (identity) => {
    seen.push(identity);
    return true;
  });

  assert.deepEqual(seen, [{ uploadRequestId, leaseGeneration: 3 }]);
  assert.equal(summary.scanned, 1);
  assert.equal(summary.deleted, 1);
  assert.equal(fs.existsSync(tempFile), false);
});

test('cleanupTempArtifacts: isEligible returning false leaves the file untouched', async () => {
  const uploadRequestId = randomUUID();
  const dir = path.join(scratchDir, 'attendance', '22222222-2222-2222-2222-222222222222', '2026-11-06');
  fs.mkdirSync(dir, { recursive: true });
  const tempFile = path.join(dir, `${uploadRequestId}.g1.${randomUUID()}.tmp`);
  fs.writeFileSync(tempFile, 'still needed');

  const summary = await provider.cleanupTempArtifacts(async () => false);

  assert.equal(summary.scanned, 1);
  assert.equal(summary.deleted, 0);
  assert.equal(summary.skipped, 1);
  assert.equal(fs.existsSync(tempFile), true);
});

test('cleanupTempArtifacts: a malformed/unrecognized filename is left completely untouched and never passed to isEligible', async () => {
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

  assert.equal(calls, 0, 'isEligible must never be called for a filename that does not match the exact expected pattern');
  assert.equal(summary.scanned, 0);
  assert.equal(fs.existsSync(strangeFile), true);
  assert.equal(fs.existsSync(finalFile), true);
});

test('cleanupTempArtifacts: an empty/nonexistent storage root is a no-op, not an error', async () => {
  fs.rmSync(scratchDir, { recursive: true, force: true });
  const summary = await provider.cleanupTempArtifacts(async () => true);
  assert.deepEqual(summary, { scanned: 0, deleted: 0, skipped: 0 });
});

test('cleanupTempArtifacts: a cleanup decision for one generation never targets a different file embedding a different generation', async () => {
  const uploadRequestId = randomUUID();
  const dir = path.join(scratchDir, 'attendance', '22222222-2222-2222-2222-222222222222', '2026-11-06');
  fs.mkdirSync(dir, { recursive: true });
  const oldGenFile = path.join(dir, `${uploadRequestId}.g1.${randomUUID()}.tmp`);
  const newGenFile = path.join(dir, `${uploadRequestId}.g2.${randomUUID()}.tmp`);
  fs.writeFileSync(oldGenFile, 'old');
  fs.writeFileSync(newGenFile, 'new');

  // Eligible only for generation 1 (simulating "current generation is 2,
  // generation 1 is strictly behind and safe; generation 2 is current and
  // not yet past its grace period").
  const summary = await provider.cleanupTempArtifacts(async (identity) => identity.leaseGeneration === 1);

  assert.equal(fs.existsSync(oldGenFile), false, 'generation 1\'s file must be deleted');
  assert.equal(fs.existsSync(newGenFile), true, 'generation 2\'s file must never be touched by a decision scoped to generation 1');
  assert.equal(summary.deleted, 1);
  assert.equal(summary.skipped, 1);
});
