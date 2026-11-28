"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const storage_service_1 = require("./storage.service");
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
class FakeProvider {
    constructor() {
        this.existingKeys = new Set();
    }
    async save(key, _buffer) {
        this.existingKeys.add(key);
    }
    async read(key) {
        return this.existingKeys.has(key) ? Buffer.from('x') : null;
    }
    async delete(key) {
        this.existingKeys.delete(key);
    }
    async exists(key) {
        return this.existingKeys.has(key);
    }
    async publishIfAbsent(key, _buffer, _identity) {
        if (this.existingKeys.has(key))
            return 'conflict';
        this.existingKeys.add(key);
        return 'published';
    }
    async cleanupTempArtifacts(_isEligible) {
        return { scanned: 0, deleted: 0, skipped: 0 };
    }
}
function makeService() {
    const provider = new FakeProvider();
    const service = new storage_service_1.StorageService(provider);
    return { service, provider };
}
// --- parseStorageKey -- the self-describing key format
// {category}/{employeeId}/{YYYY-MM-DD}/{uuid}{ext} -------------------------
(0, node_test_1.test)('parseStorageKey: a well-formed attendance key parses to its category and employeeId', () => {
    const { service } = makeService();
    const result = service.parseStorageKey('attendance/11111111-1111-1111-1111-111111111111/2026-11-01/abc.jpg');
    strict_1.default.deepEqual(result, { category: storage_service_1.StorageCategory.ATTENDANCE, employeeId: '11111111-1111-1111-1111-111111111111' });
});
(0, node_test_1.test)('parseStorageKey: each of the five known categories parses correctly', () => {
    const { service } = makeService();
    const employeeId = '11111111-1111-1111-1111-111111111111';
    for (const category of Object.values(storage_service_1.StorageCategory)) {
        const result = service.parseStorageKey(`${category}/${employeeId}/2026-11-01/abc.jpg`);
        strict_1.default.deepEqual(result, { category, employeeId });
    }
});
(0, node_test_1.test)('parseStorageKey: an unrecognized category is rejected', () => {
    const { service } = makeService();
    const result = service.parseStorageKey('not-a-real-category/11111111-1111-1111-1111-111111111111/2026-11-01/abc.jpg');
    strict_1.default.equal(result, null);
});
(0, node_test_1.test)('parseStorageKey: a malformed (non-uuid) employeeId segment is rejected', () => {
    const { service } = makeService();
    const result = service.parseStorageKey('attendance/not-a-uuid/2026-11-01/abc.jpg');
    strict_1.default.equal(result, null);
});
(0, node_test_1.test)('parseStorageKey: too few segments is rejected', () => {
    const { service } = makeService();
    const result = service.parseStorageKey('attendance/11111111-1111-1111-1111-111111111111/abc.jpg');
    strict_1.default.equal(result, null);
});
(0, node_test_1.test)('parseStorageKey: too many segments is rejected', () => {
    const { service } = makeService();
    const result = service.parseStorageKey('attendance/11111111-1111-1111-1111-111111111111/2026-11-01/sub/abc.jpg');
    strict_1.default.equal(result, null);
});
(0, node_test_1.test)('parseStorageKey: a path-traversal-shaped key is rejected (fails the segment-count/category/uuid checks, never reaches the filesystem)', () => {
    const { service } = makeService();
    const result = service.parseStorageKey('../../etc/passwd');
    strict_1.default.equal(result, null);
});
// --- exists -----------------------------------------------------------
(0, node_test_1.test)('exists: a key that was actually saved returns true', async () => {
    const { service, provider } = makeService();
    provider.existingKeys.add('attendance/11111111-1111-1111-1111-111111111111/2026-11-01/abc.jpg');
    const result = await service.exists('attendance/11111111-1111-1111-1111-111111111111/2026-11-01/abc.jpg');
    strict_1.default.equal(result, true);
});
(0, node_test_1.test)('exists: a key that was never saved returns false', async () => {
    const { service } = makeService();
    const result = await service.exists('attendance/11111111-1111-1111-1111-111111111111/2026-11-01/abc.jpg');
    strict_1.default.equal(result, false);
});
(0, node_test_1.test)('exists: a key containing ".." is rejected before reaching the provider at all', async () => {
    const { service, provider } = makeService();
    provider.existingKeys.add('../../etc/passwd');
    const result = await service.exists('../../etc/passwd');
    strict_1.default.equal(result, false);
});
(0, node_test_1.test)('exists: an empty key is rejected', async () => {
    const { service } = makeService();
    const result = await service.exists('');
    strict_1.default.equal(result, false);
});
