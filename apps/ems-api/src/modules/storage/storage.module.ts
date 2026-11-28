import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageController } from './storage.controller';
import { StorageService } from './storage.service';
import { AttendanceStorageAuthorizationService } from './attendance-storage-authorization.service';
import { AttendancePhotoUploadConfig } from './attendance-photo-upload.config';
import { AttendancePhotoUploadReservationService } from './attendance-photo-upload-reservation.service';
import { AttendancePhotoUploadCleanupService } from './attendance-photo-upload-cleanup.service';
import { STORAGE_PROVIDER } from './storage-provider.interface';
import { LocalDiskStorageProvider } from './local-disk-storage.provider';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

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
@Module({
  imports: [TypeOrmModule.forFeature([User]), AuthModule],
  controllers: [StorageController],
  providers: [
    StorageService,
    AttendanceStorageAuthorizationService,
    AttendancePhotoUploadConfig,
    AttendancePhotoUploadReservationService,
    AttendancePhotoUploadCleanupService,
    { provide: STORAGE_PROVIDER, useClass: LocalDiskStorageProvider },
  ],
  exports: [StorageService],
})
export class StorageModule {}
