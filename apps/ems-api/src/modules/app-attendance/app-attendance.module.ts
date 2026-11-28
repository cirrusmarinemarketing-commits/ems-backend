import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeviceScan } from '../device-scans/entities/device-scan.entity';
import { DeviceScansModule } from '../device-scans/device-scans.module';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../storage/storage.module';
import { User } from '../user-access/entities/user.entity';
import { AppAttendanceController } from './app-attendance.controller';
import { AppAttendanceService } from './app-attendance.service';

// claude_prompt.txt (v84 -- App Attendance Backend Implementation):
// DeviceScansModule is imported for its exported DeviceScansService
// (device-scans.module.ts, unchanged) -- used here only for
// findAllWindows(), the one existing public method this new service
// genuinely reuses, not modified or extended. DeviceScan is registered
// directly here too (same already-established pattern as every other
// module in this app independently registering User for its own guards,
// e.g. ClockAttendanceModule/DeviceScansModule each do this without
// importing each other) -- the new service needs its own transactional
// access to this entity (advisory lock + targeted insert + recompute),
// which DeviceScansService does not expose and this phase must not add to
// it. AuthModule/User follow the identical JwtAuthGuard/PermissionGuard
// support pattern every other authenticated module already uses.
// claude_prompt.txt (v151 -- Storage Authorization + Attendance Photo
// Integration): StorageModule added so AppAttendanceService can inject
// StorageService (selfieStorageKey validation, §5.2) -- exported from that
// module already, same already-established cross-module pattern this file
// uses for DeviceScansModule/AuthModule.
@Module({
  imports: [TypeOrmModule.forFeature([DeviceScan, User]), DeviceScansModule, AuthModule, StorageModule],
  controllers: [AppAttendanceController],
  providers: [AppAttendanceService],
})
export class AppAttendanceModule {}
