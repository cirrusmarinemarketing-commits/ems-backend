"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StorageModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const storage_controller_1 = require("./storage.controller");
const storage_service_1 = require("./storage.service");
const attendance_storage_authorization_service_1 = require("./attendance-storage-authorization.service");
const attendance_photo_upload_config_1 = require("./attendance-photo-upload.config");
const attendance_photo_upload_reservation_service_1 = require("./attendance-photo-upload-reservation.service");
const attendance_photo_upload_cleanup_service_1 = require("./attendance-photo-upload-cleanup.service");
const storage_provider_interface_1 = require("./storage-provider.interface");
const local_disk_storage_provider_1 = require("./local-disk-storage.provider");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
// Storage-provider-agnostic by design (task requirement 7): every other
// module only ever depends on StorageService; swapping local disk for
// S3/R2/etc. later is a one-line change to the `useClass` binding below,
// nothing else in this module -- or any of its callers -- changes.
//
// [Guard wiring] Only JwtAuthGuard is applied on the controller (no
// PermissionGuard/@RequirePermission -- this is generic cross-cutting
// upload/download infra with no module of its own), but JwtAuthGuard still
// needs its own User repository binding in this module, exactly as every
// other guarded module registers User + AuthModule.
// [v153 -- Table-Aware Attendance Storage Authorization] Attendance
// Storage Authorization & Concurrent Idempotency Test] AttendanceStorage
// AuthorizationService added as a provider here (not its own module) --
// it needs only DataSource (globally available via TypeOrmCoreModule,
// confirmed by PermissionsService's own identical @InjectDataSource()
// usage with no special module import) and PermissionsService (already
// available via AuthModule, already imported). It deliberately does NOT
// import WorkAssignmentModule for the hr.work_sessions "assigned
// teammate" exception -- WorkAssignmentModule -> TeamMemberModule ->
// StorageModule (confirmed in team-members.module.ts) would be circular;
// see the service's own file comment for the direct-SQL alternative used
// instead.
// claude_prompt.txt (v170 -- Backend Attendance Photo Upload Idempotency
// Implementation): AttendancePhotoUploadReservationService and
// AttendancePhotoUploadCleanupService added as providers here, same
// reasoning as AttendanceStorageAuthorizationService above -- both need
// only DataSource (already globally available, no new import) and
// StorageService (already a provider here). AttendancePhotoUploadConfig
// needs only ConfigService (globally available via ConfigModule.forRoot({
// isGlobal: true}) in app.module.ts, confirmed by AppAttendanceService's
// own identical ConfigService injection with no module import of its
// own). ScheduleModule.forRoot() is already registered globally in
// app.module.ts (confirmed this round) -- @Cron() in
// AttendancePhotoUploadCleanupService needs no further module wiring.
let StorageModule = class StorageModule {
};
exports.StorageModule = StorageModule;
exports.StorageModule = StorageModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [storage_controller_1.StorageController],
        providers: [
            storage_service_1.StorageService,
            attendance_storage_authorization_service_1.AttendanceStorageAuthorizationService,
            attendance_photo_upload_config_1.AttendancePhotoUploadConfig,
            attendance_photo_upload_reservation_service_1.AttendancePhotoUploadReservationService,
            attendance_photo_upload_cleanup_service_1.AttendancePhotoUploadCleanupService,
            { provide: storage_provider_interface_1.STORAGE_PROVIDER, useClass: local_disk_storage_provider_1.LocalDiskStorageProvider },
        ],
        exports: [storage_service_1.StorageService],
    })
], StorageModule);
