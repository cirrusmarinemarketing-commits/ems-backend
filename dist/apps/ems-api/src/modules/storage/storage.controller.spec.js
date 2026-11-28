"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const common_1 = require("@nestjs/common");
const storage_controller_1 = require("./storage.controller");
const storage_service_1 = require("./storage.service");
// claude_prompt.txt (v151 -- Storage Authorization + Attendance Photo
// Integration): this repo's existing node:test convention -- plain fakes,
// no NestJS TestingModule/DI container (same shape as
// app-attendance.controller.spec.ts). Covers task §8's "Upload
// Authorization" and "Download Authorization" required scenarios.
function makeUser(id) {
    return { id };
}
function makeController(opts = {}) {
    const savedUploads = opts.savedUploads ?? [];
    const permissionCodes = new Set(opts.permissionCodes ?? []);
    const attendanceAuthorizeCalls = [];
    const storageService = {
        saveUpload: async (category, employeeId) => {
            savedUploads.push({ category, employeeId });
            return { storageKey: `${category}/${employeeId}/2026-11-01/x.jpg` };
        },
        parseStorageKey: () => (opts.parsedKey === undefined ? null : opts.parsedKey),
        read: async () => (opts.fileBuffer === undefined ? null : opts.fileBuffer),
        contentTypeFor: () => 'image/jpeg',
    };
    const permissionsService = {
        getPermissionCodesForUser: async () => permissionCodes,
    };
    const attendanceStorageAuthorizationService = {
        isAuthorized: async (key, userId) => {
            attendanceAuthorizeCalls.push({ key, userId });
            return opts.attendanceAuthorized ?? false;
        },
    };
    // claude_prompt.txt (v170): none of this file's existing tests send
    // `uploadRequestId`, so this fake's method is never actually invoked by
    // them -- present only to satisfy the controller's (now four-argument)
    // constructor. The reservation flow's own behavior is covered by
    // attendance-photo-upload-reservation.service.spec.ts.
    const attendancePhotoUploadReservationService = {
        uploadOrRecover: async () => {
            throw new Error('not expected to be called by this file\'s existing tests');
        },
    };
    const controller = new storage_controller_1.StorageController(storageService, permissionsService, attendanceStorageAuthorizationService, attendancePhotoUploadReservationService);
    return { controller, savedUploads, attendanceAuthorizeCalls };
}
function fakeFile() {
    return { buffer: Buffer.from('x'), originalname: 'a.jpg', mimetype: 'image/jpeg' };
}
// --- Upload authorization (task §8 "Upload Authorization") --------------
(0, node_test_1.test)('upload: an employee uploading to their own id in a self-service category succeeds', async () => {
    const { controller, savedUploads } = makeController();
    await controller.upload({ category: storage_service_1.StorageCategory.ATTENDANCE, employeeId: 'user-1' }, makeUser('user-1'), fakeFile());
    strict_1.default.deepEqual(savedUploads, [{ category: storage_service_1.StorageCategory.ATTENDANCE, employeeId: 'user-1' }]);
});
(0, node_test_1.test)('upload: an employee cannot claim another employee\'s identity for a category with no delegated-upload workflow (attendance)', async () => {
    const { controller } = makeController({ permissionCodes: ['attendance.update', 'device_scans.read'] });
    await strict_1.default.rejects(() => controller.upload({ category: storage_service_1.StorageCategory.ATTENDANCE, employeeId: 'user-2' }, makeUser('user-1'), fakeFile()), common_1.ForbiddenException);
});
(0, node_test_1.test)('upload: unauthorized cross-employee upload is rejected for job-checkin without the override permission', async () => {
    const { controller } = makeController({ permissionCodes: [] });
    await strict_1.default.rejects(() => controller.upload({ category: storage_service_1.StorageCategory.JOB_CHECKIN, employeeId: 'user-2' }, makeUser('user-1'), fakeFile()), common_1.ForbiddenException);
});
(0, node_test_1.test)('upload: authorized administrative upload works for job-checkin when the caller holds work_orders.update', async () => {
    const { controller, savedUploads } = makeController({ permissionCodes: ['work_orders.update'] });
    await controller.upload({ category: storage_service_1.StorageCategory.JOB_CHECKIN, employeeId: 'user-2' }, makeUser('user-1'), fakeFile());
    strict_1.default.deepEqual(savedUploads, [{ category: storage_service_1.StorageCategory.JOB_CHECKIN, employeeId: 'user-2' }]);
});
(0, node_test_1.test)('upload: authorized administrative upload works for job-checkout when the caller holds work_orders.update', async () => {
    const { controller, savedUploads } = makeController({ permissionCodes: ['work_orders.update'] });
    await controller.upload({ category: storage_service_1.StorageCategory.JOB_CHECKOUT, employeeId: 'user-2' }, makeUser('user-1'), fakeFile());
    strict_1.default.deepEqual(savedUploads, [{ category: storage_service_1.StorageCategory.JOB_CHECKOUT, employeeId: 'user-2' }]);
});
(0, node_test_1.test)('upload: a caller holding work_orders.update cannot use it to override the technician-report category (permission is category-specific)', async () => {
    const { controller } = makeController({ permissionCodes: ['work_orders.update'] });
    await strict_1.default.rejects(() => controller.upload({ category: storage_service_1.StorageCategory.TECHNICIAN_REPORT, employeeId: 'user-2' }, makeUser('user-1'), fakeFile()), common_1.ForbiddenException);
});
(0, node_test_1.test)('upload: authorized administrative upload works for technician-report when the caller holds technician_reports.update', async () => {
    const { controller, savedUploads } = makeController({ permissionCodes: ['technician_reports.update'] });
    await controller.upload({ category: storage_service_1.StorageCategory.TECHNICIAN_REPORT, employeeId: 'user-2' }, makeUser('user-1'), fakeFile());
    strict_1.default.deepEqual(savedUploads, [{ category: storage_service_1.StorageCategory.TECHNICIAN_REPORT, employeeId: 'user-2' }]);
});
(0, node_test_1.test)('upload: profile-photo uploads are rejected on this endpoint even for a self-upload (unsupported category/workflow combination)', async () => {
    const { controller } = makeController();
    await strict_1.default.rejects(() => controller.upload({ category: storage_service_1.StorageCategory.PROFILE_PHOTO, employeeId: 'user-1' }, makeUser('user-1'), fakeFile()), common_1.ForbiddenException);
});
(0, node_test_1.test)('upload: profile-photo uploads are rejected even for an administrative caller (no workflow maps to this endpoint for this category)', async () => {
    const { controller } = makeController({ permissionCodes: ['team_members.update', 'user_access.update'] });
    await strict_1.default.rejects(() => controller.upload({ category: storage_service_1.StorageCategory.PROFILE_PHOTO, employeeId: 'user-2' }, makeUser('user-1'), fakeFile()), common_1.ForbiddenException);
});
// --- Download authorization (task §8 "Download Authorization") ---------
// claude_prompt.txt (v153 Part B): attendance-category downloads now
// delegate entirely to AttendanceStorageAuthorizationService -- the full
// permission matrix (per source table, ambiguous cases, etc.) is covered
// by attendance-storage-authorization.service.spec.ts. These tests verify
// only the controller's own delegation contract: it calls the service
// with the exact requested key and the authenticated caller's id, and
// respects whatever boolean it returns -- nothing more.
(0, node_test_1.test)('getFile (attendance): succeeds when AttendanceStorageAuthorizationService authorizes', async () => {
    const { controller } = makeController({
        parsedKey: { category: storage_service_1.StorageCategory.ATTENDANCE, employeeId: 'user-2' },
        fileBuffer: Buffer.from('img'),
        attendanceAuthorized: true,
    });
    const req = { params: { path: ['attendance', 'user-2', '2026-11-01', 'x.jpg'] } };
    const res = { set: () => undefined };
    const result = await controller.getFile(req, makeUser('user-1'), res);
    strict_1.default.ok(result);
});
(0, node_test_1.test)('getFile (attendance): rejects (403) when AttendanceStorageAuthorizationService denies', async () => {
    const { controller } = makeController({
        parsedKey: { category: storage_service_1.StorageCategory.ATTENDANCE, employeeId: 'user-2' },
        fileBuffer: Buffer.from('img'),
        attendanceAuthorized: false,
    });
    const req = { params: { path: ['attendance', 'user-2', '2026-11-01', 'x.jpg'] } };
    const res = { set: () => undefined };
    await strict_1.default.rejects(() => controller.getFile(req, makeUser('user-1'), res), common_1.ForbiddenException);
});
(0, node_test_1.test)('getFile (attendance): delegates with the exact requested key and the authenticated caller\'s own id, never the key\'s embedded employeeId segment', async () => {
    const { controller, attendanceAuthorizeCalls } = makeController({
        parsedKey: { category: storage_service_1.StorageCategory.ATTENDANCE, employeeId: 'user-2' },
        fileBuffer: Buffer.from('img'),
        attendanceAuthorized: true,
    });
    const req = { params: { path: ['attendance', 'user-2', '2026-11-01', 'x.jpg'] } };
    const res = { set: () => undefined };
    await controller.getFile(req, makeUser('user-1'), res);
    strict_1.default.deepEqual(attendanceAuthorizeCalls, [{ key: 'attendance/user-2/2026-11-01/x.jpg', userId: 'user-1' }]);
});
(0, node_test_1.test)('getFile (attendance): a path-based "self" match is NOT trusted on its own -- the service is still consulted even when parsed.employeeId === caller.id', async () => {
    // claude_prompt.txt v153: "Do not infer ownership solely from the
    // filename or Storage Key path" -- even a key whose own employeeId
    // segment equals the caller must still go through the real DB-backed
    // resolver, which could legitimately deny it (e.g. ownership ambiguity
    // discovered at the DB level). Asserted here by having the fake service
    // deny even a same-id key, and confirming the controller does NOT
    // short-circuit around it.
    const { controller, attendanceAuthorizeCalls } = makeController({
        parsedKey: { category: storage_service_1.StorageCategory.ATTENDANCE, employeeId: 'user-1' },
        fileBuffer: Buffer.from('img'),
        attendanceAuthorized: false,
    });
    const req = { params: { path: ['attendance', 'user-1', '2026-11-01', 'x.jpg'] } };
    const res = { set: () => undefined };
    await strict_1.default.rejects(() => controller.getFile(req, makeUser('user-1'), res), common_1.ForbiddenException);
    strict_1.default.equal(attendanceAuthorizeCalls.length, 1, 'the authorization service must have been consulted, not bypassed');
});
(0, node_test_1.test)('getFile: an invalid/malformed storage key is rejected (400) before any filesystem read', async () => {
    const { controller } = makeController({ parsedKey: null });
    const req = { params: { path: ['not', 'a', 'real', 'key'] } };
    const res = { set: () => undefined };
    await strict_1.default.rejects(() => controller.getFile(req, makeUser('user-1'), res), common_1.BadRequestException);
});
(0, node_test_1.test)('getFile: a well-formed, authorized key that has no stored file is a 404, not a 403/500', async () => {
    const { controller } = makeController({
        parsedKey: { category: storage_service_1.StorageCategory.ATTENDANCE, employeeId: 'user-1' },
        fileBuffer: null,
        attendanceAuthorized: true,
    });
    const req = { params: { path: ['attendance', 'user-1', '2026-11-01', 'x.jpg'] } };
    const res = { set: () => undefined };
    await strict_1.default.rejects(() => controller.getFile(req, makeUser('user-1'), res), common_1.NotFoundException);
});
(0, node_test_1.test)('getFile: path traversal attempts remain rejected (a ".."-shaped path never parses to a valid key)', async () => {
    const { controller } = makeController({ parsedKey: null });
    const req = { params: { path: ['..', '..', 'etc', 'passwd'] } };
    const res = { set: () => undefined };
    await strict_1.default.rejects(() => controller.getFile(req, makeUser('user-1'), res), common_1.BadRequestException);
});
(0, node_test_1.test)('getFile: a profile-photo file is accessible to a caller holding team_members.read even when it is not their own', async () => {
    const { controller } = makeController({
        parsedKey: { category: storage_service_1.StorageCategory.PROFILE_PHOTO, employeeId: 'user-2' },
        fileBuffer: Buffer.from('img'),
        permissionCodes: ['team_members.read'],
    });
    const req = { params: { path: ['profile-photo', 'user-2', '2026-11-01', 'x.jpg'] } };
    const res = { set: () => undefined };
    const result = await controller.getFile(req, makeUser('user-1'), res);
    strict_1.default.ok(result);
});
