"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StorageService = exports.ALLOWED_IMAGE_MIME_PATTERN = exports.MAX_UPLOAD_BYTES = exports.StorageCategory = void 0;
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const path_1 = require("path");
const storage_provider_interface_1 = require("./storage-provider.interface");
const bangkok_time_util_1 = require("../../common/bangkok-time.util");
const is_uuid_like_1 = require("../../common/is-uuid-like");
// Reuses the exact three categories the task names -- attendance/{employeeId}/{date}/...,
// job-checkin/{employeeId}/{date}/..., job-checkout/{employeeId}/{date}/... --
// mapping 1:1 onto the two existing concepts this evidence gets attached to:
// Employee Attendance (hr.clock_attendance.selfie_storage_key) and
// Technician Job Check-in/Check-out (hr.work_sessions.check_in_selfie_storage_key /
// check_out_selfie_storage_key).
//
// [Technician Report photo upload] TECHNICIAN_REPORT added for
// operations.technician_reports.photos (a jsonb {url, caption}[] array --
// see PhotoListField.tsx) -- a genuinely distinct evidence concept from the
// three above (report photo documentation, not attendance/check-in/
// check-out evidence), reusing the SAME upload/retrieval infrastructure
// (StorageService/StorageProvider/GET /storage/files) rather than a new
// storage system.
var StorageCategory;
(function (StorageCategory) {
    StorageCategory["ATTENDANCE"] = "attendance";
    StorageCategory["JOB_CHECKIN"] = "job-checkin";
    StorageCategory["JOB_CHECKOUT"] = "job-checkout";
    StorageCategory["TECHNICIAN_REPORT"] = "technician-report";
    // [Restore access_scope, make it editable, add profile photo upload,
    // claude_prompt.txt] A person's profile picture (core.users.profile) --
    // reuses this same upload/retrieval infrastructure rather than a new
    // storage system, per the task's own instruction to reuse what exists.
    StorageCategory["PROFILE_PHOTO"] = "profile-photo";
    // claude_prompt.txt ("Round 7"), Task 6: part images and request
    // evidence images -- reuses this same upload/retrieval infrastructure
    // ("reuse its convention for storage location and serving"), via a new,
    // separate, minimal controller (inventory/uploads), not this module's
    // own StorageController -- that controller's per-category permission-
    // delegation logic doesn't apply here at all ("protect it only with the
    // existing authentication, no permission check").
    StorageCategory["INVENTORY"] = "inventory";
})(StorageCategory || (exports.StorageCategory = StorageCategory = {}));
const EXT_TO_CONTENT_TYPE = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
};
const MIME_TO_EXT = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
};
exports.MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB -- a phone selfie photo, not a document upload
exports.ALLOWED_IMAGE_MIME_PATTERN = /^image\/(jpeg|png|webp|gif)$/;
let StorageService = class StorageService {
    constructor(provider) {
        this.provider = provider;
    }
    // Dynamic, server-generated key -- never the client's filename or path
    // verbatim, and never trusts a client-supplied date (mirrors this
    // codebase's existing "every timestamp is server-stamped" rule for
    // attendance/work-session events). Format:
    // {category}/{employeeId}/{YYYY-MM-DD}/{uuid}{ext}
    async saveUpload(category, employeeId, file) {
        const ext = this.extensionFor(file);
        const dateKey = (0, bangkok_time_util_1.toBangkokDateKey)(new Date());
        const storageKey = `${category}/${employeeId}/${dateKey}/${(0, crypto_1.randomUUID)()}${ext}`;
        await this.provider.save(storageKey, file.buffer);
        return { storageKey };
    }
    // claude_prompt.txt (v170): was private; made public (behavior
    // unchanged) so AttendancePhotoUploadReservationService can compute the
    // same extension a plain saveUpload() would, without duplicating this
    // mapping -- "avoid duplicating fragile path logic across call sites"
    // applied to the reservation flow's own stable-key construction below.
    extensionFor(file) {
        const fromName = (0, path_1.extname)(file.originalname ?? '').toLowerCase();
        if (fromName && EXT_TO_CONTENT_TYPE[fromName])
            return fromName;
        return MIME_TO_EXT[file.mimetype] ?? '.bin';
    }
    // claude_prompt.txt (v170, design per v169 §1/§6 "the date and extension
    // are frozen at reservation time"): called exactly once, only when
    // AttendancePhotoUploadReservationService is about to attempt a FRESH
    // reservation INSERT -- never recomputed on a conflict/retry, which
    // reuses whatever `storage_key` the existing row already has instead.
    // Deliberately uses `uploadRequestId` as the filename component (not a
    // fresh randomUUID(), unlike plain saveUpload()) so the key is stable
    // and reproducible for the SAME identity across every retry.
    buildReservedStorageKey(category, employeeId, uploadRequestId, file) {
        const ext = this.extensionFor(file);
        const dateKey = (0, bangkok_time_util_1.toBangkokDateKey)(new Date());
        return `${category}/${employeeId}/${dateKey}/${uploadRequestId}${ext}`;
    }
    contentTypeFor(storageKey) {
        return EXT_TO_CONTENT_TYPE[(0, path_1.extname)(storageKey).toLowerCase()] ?? 'application/octet-stream';
    }
    async read(storageKey) {
        // Belt-and-suspenders alongside LocalDiskStorageProvider's own
        // root-escape guard -- reject obviously-hostile keys before they ever
        // reach a provider.
        if (!storageKey || storageKey.includes('..')) {
            throw new common_1.BadRequestException('Invalid storage key');
        }
        return this.provider.read(storageKey);
    }
    // [Storage Authorization + Attendance Photo Integration, claude_prompt.txt
    // v151] Same validity guard as `read`, but a boolean existence probe --
    // used by AppAttendanceService to confirm a client-supplied storage key
    // actually references an uploaded file (task §5.2) without reading its
    // bytes.
    async exists(storageKey) {
        if (!storageKey || storageKey.includes('..'))
            return false;
        return this.provider.exists(storageKey);
    }
    // [Storage Authorization + Attendance Photo Integration, claude_prompt.txt
    // v151] Storage keys are self-describing by construction (saveUpload's
    // own `{category}/{employeeId}/{YYYY-MM-DD}/{uuid}{ext}` format) -- this
    // is the one place that structure is parsed back out, so both
    // StorageController's download authorization and any consumer validating
    // a client-supplied key (e.g. AppAttendanceService) resolve ownership the
    // same way, rather than each re-implementing their own path-splitting.
    // Deliberately does NOT consult the filesystem or a database -- this is a
    // pure, cheap structural check; callers that also need to confirm the
    // file actually exists call `exists()` separately.
    parseStorageKey(key) {
        if (typeof key !== 'string')
            return null;
        const segments = key.split('/');
        if (segments.length !== 4)
            return null;
        const [category, employeeId, dateSegment, filename] = segments;
        if (!Object.values(StorageCategory).includes(category))
            return null;
        if (!is_uuid_like_1.UUID_SHAPE.test(employeeId))
            return null;
        if (!dateSegment || !filename)
            return null;
        return { category: category, employeeId };
    }
    // [Restore access_scope, make it editable, add profile photo upload,
    // claude_prompt.txt] Same key-validation belt-and-suspenders as `read`.
    async delete(storageKey) {
        if (!storageKey || storageKey.includes('..')) {
            throw new common_1.BadRequestException('Invalid storage key');
        }
        await this.provider.delete(storageKey);
    }
    // claude_prompt.txt (v170): thin passthroughs, same validity guard as
    // `read`/`delete`/`exists` -- StorageService stays the single entry
    // point every caller depends on (storage.module.ts's own stated design
    // goal), even though these two methods exist only to support
    // AttendancePhotoUploadReservationService today.
    async publishIfAbsent(storageKey, buffer, identity) {
        if (!storageKey || storageKey.includes('..')) {
            throw new common_1.BadRequestException('Invalid storage key');
        }
        return this.provider.publishIfAbsent(storageKey, buffer, identity);
    }
    async cleanupTempArtifacts(isEligible) {
        return this.provider.cleanupTempArtifacts(isEligible);
    }
};
exports.StorageService = StorageService;
exports.StorageService = StorageService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(storage_provider_interface_1.STORAGE_PROVIDER)),
    __metadata("design:paramtypes", [Object])
], StorageService);
