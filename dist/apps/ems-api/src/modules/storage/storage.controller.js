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
exports.StorageController = void 0;
/// <reference types="multer" />
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const storage_service_1 = require("./storage.service");
const attendance_storage_authorization_service_1 = require("./attendance-storage-authorization.service");
const attendance_photo_upload_reservation_service_1 = require("./attendance-photo-upload-reservation.service");
const upload_evidence_photo_dto_1 = require("./dto/upload-evidence-photo.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const permissions_service_1 = require("../auth/permissions.service");
const user_entity_1 = require("../user-access/entities/user.entity");
// claude_prompt.txt (v151 -- Storage Authorization + Attendance Photo
// Integration, §3): the admin/"on behalf of another employee" override
// permission for an UPLOAD whose dto.employeeId differs from the
// authenticated caller. Every permission code here is an EXISTING one,
// discovered from the actual controller that already governs delegated
// access to the underlying record this category's evidence attaches to
// (see PROGRESS_LOG.md's own v151 report §B for the exact call sites):
// work_orders.update already gates WorkSessionController's own
// check-in/check-out "correct someone else's session" override;
// technician_reports.update already gates TechnicianReportController's own
// "edit any report, any technician" override. ATTENDANCE has no entry --
// no delegated-upload workflow exists anywhere in this codebase for either
// attendance evidence concept (AttendanceClockCard and ClockController's
// own checkIn/checkOut both hard-code the caller's own id, no override
// path) -- self-only, deliberately, not merely unimplemented. PROFILE_PHOTO
// has no entry because it is rejected outright by `upload()` below (see
// its own comment).
const UPLOAD_DELEGATION_PERMISSION = {
    [storage_service_1.StorageCategory.JOB_CHECKIN]: 'work_orders.update',
    [storage_service_1.StorageCategory.JOB_CHECKOUT]: 'work_orders.update',
    [storage_service_1.StorageCategory.TECHNICIAN_REPORT]: 'technician_reports.update',
};
// claude_prompt.txt (v151 §3.2, narrowed by v153 Part B): the admin/
// elevated-viewer override permission(s) for a DOWNLOAD whose key does not
// belong to the caller. ATTENDANCE is deliberately NOT listed here as of
// v153 -- a single permission-list per category cannot correctly express
// "the download rule depends on which of three different source tables
// (hr.clock_attendance / hr.device_scans / hr.work_sessions) actually
// references this specific key," so that category is now resolved by the
// dedicated AttendanceStorageAuthorizationService instead (see getFile()
// below) -- see PROGRESS_LOG.md's own v152/v153 reports for why the old
// flat OR-list (`attendance.update` OR `device_scans.read`) let an
// Accountant (who holds the former but not the latter) download an App
// Attendance photo that `device_scans.read`'s own deliberately
// elevated-only design never intended them to see. PROFILE_PHOTO lists the
// two existing "view this person's record" permissions (team_members.read
// / user_access.read) -- no narrower existing permission maps to "view
// just the photo," and the task's own instruction is to document rather
// than invent one if no exact fit exists; viewing the person record these
// two permissions already gate is the closest existing fit. JOB_CHECKIN/
// JOB_CHECKOUT/TECHNICIAN_REPORT are unchanged from v151 -- each already
// maps to exactly one source table/permission pair, so the ambiguity that
// motivated moving ATTENDANCE out never applies to them.
const DOWNLOAD_DELEGATION_PERMISSIONS = {
    [storage_service_1.StorageCategory.JOB_CHECKIN]: ['work_orders.update'],
    [storage_service_1.StorageCategory.JOB_CHECKOUT]: ['work_orders.update'],
    [storage_service_1.StorageCategory.TECHNICIAN_REPORT]: ['technician_reports.update'],
    [storage_service_1.StorageCategory.PROFILE_PHOTO]: ['team_members.read', 'user_access.read'],
};
// Backs "an upload endpoint for attendance/job evidence photos" (task
// requirement 1). Two routes: POST .../uploads to store a photo and get
// back its storage key, GET .../files/* to retrieve one back out (used by
// both an <img src> in the frontend and this same session's own live test).
//
// claude_prompt.txt (v151): both routes used to trust the request alone
// (JwtAuthGuard only -- any authenticated user could upload as, or
// download, any employeeId). Both now additionally resolve the caller's
// own identity (@CurrentUser()) and cross-check it against the target
// identity embedded in the request/key, falling back to an explicit,
// pre-existing elevated permission (never a newly-invented one) only for
// the categories that have a genuine delegated/admin workflow today.
let StorageController = class StorageController {
    constructor(storageService, permissionsService, attendanceStorageAuthorizationService, attendancePhotoUploadReservationService) {
        this.storageService = storageService;
        this.permissionsService = permissionsService;
        this.attendanceStorageAuthorizationService = attendanceStorageAuthorizationService;
        this.attendancePhotoUploadReservationService = attendancePhotoUploadReservationService;
    }
    async upload(dto, user, file) {
        // claude_prompt.txt (v151 §3.1): profile-photo uploads never reach this
        // endpoint in practice -- the real workflow (team-members.service.ts /
        // user-access.service.ts's own uploadPhoto(), each gated on
        // team_members.update / user_access.update on their own dedicated
        // routes) calls StorageService.saveUpload() directly, bypassing this
        // controller entirely. There is no legitimate self- or admin-service
        // caller of THIS endpoint for this category, so it is rejected outright
        // rather than silently accepted under a guess at a permission rule.
        if (dto.category === storage_service_1.StorageCategory.PROFILE_PHOTO) {
            throw new common_1.ForbiddenException('Profile photo uploads are not accepted on this endpoint -- use the dedicated profile photo endpoint for the relevant person record.', { errorCode: 'STORAGE_CATEGORY_NOT_SUPPORTED' });
        }
        // claude_prompt.txt (v151 §3.1): the authenticated identity is
        // authoritative for a normal (self) upload -- dto.employeeId is only
        // ever trusted when it names someone ELSE, and only then subject to an
        // explicit permission check; a self-upload is pinned to user.id
        // regardless of what the client sent, so merely restating one's own id
        // can never be mistaken for the delegated-upload path.
        let targetEmployeeId = user.id;
        if (dto.employeeId !== user.id) {
            const overridePermission = UPLOAD_DELEGATION_PERMISSION[dto.category];
            const authorized = overridePermission ? await this.callerHasPermission(user.id, overridePermission) : false;
            if (!authorized) {
                throw new common_1.ForbiddenException(overridePermission
                    ? `You can only upload a file for yourself -- uploading on behalf of another employee for this category requires the '${overridePermission}' permission.`
                    : 'You can only upload a file for yourself -- there is no delegated upload workflow for this category.', { errorCode: 'STORAGE_UPLOAD_NOT_AUTHORIZED' });
            }
            targetEmployeeId = dto.employeeId;
        }
        // claude_prompt.txt (v170 -- Backend Attendance Photo Upload
        // Idempotency Implementation): additive branch only -- a request that
        // omits `uploadRequestId` falls through to the exact, unmodified
        // `saveUpload()` call every existing caller already gets (v169 §7
        // "requests without uploadRequestId must retain the existing upload
        // behavior"). `targetEmployeeId` (already resolved above, self or
        // delegated) is passed through unchanged to the reservation flow too
        // -- its own identity/ownership resolution is not re-done or
        // weakened, only reused.
        if (dto.uploadRequestId) {
            return this.attendancePhotoUploadReservationService.uploadOrRecover({
                userId: targetEmployeeId,
                uploadRequestId: dto.uploadRequestId,
                category: dto.category,
                file,
            });
        }
        return this.storageService.saveUpload(dto.category, targetEmployeeId, file);
    }
    // Wildcard route (not a single :key param) because a storage key contains
    // slashes (category/employeeId/date/filename) -- path-to-regexp's named
    // splat syntax captures the rest of the path as req.params.path (an
    // array of segments, joined back below).
    async getFile(req, user, res) {
        const pathParam = req.params['path'];
        const key = Array.isArray(pathParam) ? pathParam.join('/') : pathParam;
        // claude_prompt.txt (v151 §3.2): ownership/category are resolved from
        // the key's own self-describing structure (StorageService.
        // parseStorageKey), never from the UUID filename's randomness alone --
        // a malformed or unrecognized-category key is rejected before any
        // filesystem access is attempted.
        const parsed = this.storageService.parseStorageKey(key);
        if (!parsed) {
            throw new common_1.BadRequestException('Invalid storage key', { errorCode: 'STORAGE_KEY_MALFORMED' });
        }
        // claude_prompt.txt (v153 Part B): the attendance category is
        // resolved against the actual database record(s) referencing this key
        // -- never from the key's own path segments, even for what looks like
        // a self-access case -- so this deliberately bypasses the generic
        // `parsed.employeeId !== user.id` path-based shortcut entirely for
        // this one category. Every other category's existing behavior
        // (including its own self-access shortcut) is untouched below.
        if (parsed.category === storage_service_1.StorageCategory.ATTENDANCE) {
            const authorized = await this.attendanceStorageAuthorizationService.isAuthorized(key, user.id);
            if (!authorized) {
                // Deliberately the SAME exception, message, and errorCode as the
                // non-attendance "not authorized" branch below -- a key with no
                // referencing record at all and a key that belongs to someone
                // else must be indistinguishable to the caller (task: "avoid
                // leaking whether another user's Storage Key exists").
                throw new common_1.ForbiddenException('You are not authorized to access this file.', { errorCode: 'STORAGE_DOWNLOAD_NOT_AUTHORIZED' });
            }
        }
        else if (parsed.employeeId !== user.id) {
            const codes = await this.permissionsService.getPermissionCodesForUser(user.id);
            const authorized = (DOWNLOAD_DELEGATION_PERMISSIONS[parsed.category] ?? []).some((code) => codes.has(code));
            if (!authorized) {
                throw new common_1.ForbiddenException('You are not authorized to access this file.', { errorCode: 'STORAGE_DOWNLOAD_NOT_AUTHORIZED' });
            }
        }
        const buffer = await this.storageService.read(key);
        if (!buffer)
            throw new common_1.NotFoundException(`No stored file for key ${key}`);
        res.set({ 'Content-Type': this.storageService.contentTypeFor(key), 'Cache-Control': 'private, max-age=31536000, immutable' });
        return new common_1.StreamableFile(buffer);
    }
    async callerHasPermission(userId, permissionCode) {
        const codes = await this.permissionsService.getPermissionCodesForUser(userId);
        return codes.has(permissionCode);
    }
};
exports.StorageController = StorageController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)('uploads'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: storage_service_1.MAX_UPLOAD_BYTES } })),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __param(2, (0, common_1.UploadedFile)(new common_1.ParseFilePipeBuilder()
        .addFileTypeValidator({ fileType: storage_service_1.ALLOWED_IMAGE_MIME_PATTERN })
        .addMaxSizeValidator({ maxSize: storage_service_1.MAX_UPLOAD_BYTES })
        .build({ errorHttpStatusCode: common_1.HttpStatus.BAD_REQUEST }))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [upload_evidence_photo_dto_1.UploadEvidencePhotoDto,
        user_entity_1.User, Object]),
    __metadata("design:returntype", Promise)
], StorageController.prototype, "upload", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)('files/{*path}'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, user_entity_1.User, Object]),
    __metadata("design:returntype", Promise)
], StorageController.prototype, "getFile", null);
exports.StorageController = StorageController = __decorate([
    (0, common_1.Controller)('storage'),
    __metadata("design:paramtypes", [storage_service_1.StorageService,
        permissions_service_1.PermissionsService,
        attendance_storage_authorization_service_1.AttendanceStorageAuthorizationService,
        attendance_photo_upload_reservation_service_1.AttendancePhotoUploadReservationService])
], StorageController);
