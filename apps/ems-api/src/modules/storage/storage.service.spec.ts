import { test } from 'node:test';
import assert from 'node:assert/strict';
import { StorageService, StorageCategory } from './storage.service';
import type { PublishIdentity, PublishIfAbsentResult, StorageProvider, TempArtifactCleanupSummary } from './storage-provider.interface';

// claude_prompt.txt (v151 -- Storage Authorization + Attendance Photo
// Integration): this repo's existing node:test convention -- plain fakes,
// no mocking library, no NestJS TestingModule (same shape as
// app-attendance.service.spec.ts / clock.service.spec.ts).
//
// claude_prompt.txt (v170): publishIfAbsent/cleanupTempArtifacts added
// with minimal, correct-enough fakes -- this file's own tests don't
// exercise either (that is
// attendance-photo-upload-reservation.service.spec.ts's job); these exist
// only so FakeProvider keeps satisfying the StorageProvider interface.
class FakeProvider implements StorageProvider {
  existingKeys = new Set<string>();

  async save(key: string, _buffer: Buffer): Promise<void> {
    this.existingKeys.add(key);
  }
  async read(key: string): Promise<Buffer | null> {
    return this.existingKeys.has(key) ? Buffer.from('x') : null;
  }
  async delete(key: string): Promise<void> {
    this.existingKeys.delete(key);
  }
  async exists(key: string): Promise<boolean> {
    return this.existingKeys.has(key);
  }
  async publishIfAbsent(key: string, _buffer: Buffer, _identity: PublishIdentity): Promise<PublishIfAbsentResult> {
    if (this.existingKeys.has(key)) return 'conflict';
    this.existingKeys.add(key);
    return 'published';
  }
  async cleanupTempArtifacts(_isEligible: (identity: PublishIdentity) => Promise<boolean>): Promise<TempArtifactCleanupSummary> {
    return { scanned: 0, deleted: 0, skipped: 0 };
  }
}

function makeService() {
  const provider = new FakeProvider();
  const service = new StorageService(provider);
  return { service, provider };
}

// --- parseStorageKey -- the self-describing key format
// {category}/{employeeId}/{YYYY-MM-DD}/{uuid}{ext} -------------------------

test('parseStorageKey: a well-formed attendance key parses to its category and employeeId', () => {
  const { service } = makeService();
  const result = service.parseStorageKey('attendance/11111111-1111-1111-1111-111111111111/2026-11-01/abc.jpg');
  assert.deepEqual(result, { category: StorageCategory.ATTENDANCE, employeeId: '11111111-1111-1111-1111-111111111111' });
});

test('parseStorageKey: each of the five known categories parses correctly', () => {
  const { service } = makeService();
  const employeeId = '11111111-1111-1111-1111-111111111111';
  for (const category of Object.values(StorageCategory)) {
    const result = service.parseStorageKey(`${category}/${employeeId}/2026-11-01/abc.jpg`);
    assert.deepEqual(result, { category, employeeId });
  }
});

test('parseStorageKey: an unrecognized category is rejected', () => {
  const { service } = makeService();
  const result = service.parseStorageKey('not-a-real-category/11111111-1111-1111-1111-111111111111/2026-11-01/abc.jpg');
  assert.equal(result, null);
});

test('parseStorageKey: a malformed (non-uuid) employeeId segment is rejected', () => {
  const { service } = makeService();
  const result = service.parseStorageKey('attendance/not-a-uuid/2026-11-01/abc.jpg');
  assert.equal(result, null);
});

test('parseStorageKey: too few segments is rejected', () => {
  const { service } = makeService();
  const result = service.parseStorageKey('attendance/11111111-1111-1111-1111-111111111111/abc.jpg');
  assert.equal(result, null);
});

test('parseStorageKey: too many segments is rejected', () => {
  const { service } = makeService();
  const result = service.parseStorageKey('attendance/11111111-1111-1111-1111-111111111111/2026-11-01/sub/abc.jpg');
  assert.equal(result, null);
});

test('parseStorageKey: a path-traversal-shaped key is rejected (fails the segment-count/category/uuid checks, never reaches the filesystem)', () => {
  const { service } = makeService();
  const result = service.parseStorageKey('../../etc/passwd');
  assert.equal(result, null);
});

// --- exists -----------------------------------------------------------

test('exists: a key that was actually saved returns true', async () => {
  const { service, provider } = makeService();
  provider.existingKeys.add('attendance/11111111-1111-1111-1111-111111111111/2026-11-01/abc.jpg');
  const result = await service.exists('attendance/11111111-1111-1111-1111-111111111111/2026-11-01/abc.jpg');
  assert.equal(result, true);
});

test('exists: a key that was never saved returns false', async () => {
  const { service } = makeService();
  const result = await service.exists('attendance/11111111-1111-1111-1111-111111111111/2026-11-01/abc.jpg');
  assert.equal(result, false);
});

test('exists: a key containing ".." is rejected before reaching the provider at all', async () => {
  const { service, provider } = makeService();
  provider.existingKeys.add('../../etc/passwd');
  const result = await service.exists('../../etc/passwd');
  assert.equal(result, false);
});

test('exists: an empty key is rejected', async () => {
  const { service } = makeService();
  const result = await service.exists('');
  assert.equal(result, false);
});
