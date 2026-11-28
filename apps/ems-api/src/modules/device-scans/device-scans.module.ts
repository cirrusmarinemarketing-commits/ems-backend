import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AttendanceWindow } from './entities/attendance-window.entity';
import { DeviceScan } from './entities/device-scan.entity';
import { DeviceScansService } from './device-scans.service';
import { DeviceScansController } from './device-scans.controller';
import { AttendanceWindowsController } from './attendance-windows.controller';
import { DeviceUserMapController } from './device-user-map.controller';
import { DeviceReceiverService } from './device-receiver.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';
import { TeamMember } from '../team-members/entities/team-member.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AttendanceWindow, DeviceScan, User, TeamMember]), AuthModule],
  controllers: [DeviceScansController, AttendanceWindowsController, DeviceUserMapController],
  providers: [DeviceScansService, DeviceReceiverService],
  exports: [DeviceScansService],
})
export class DeviceScansModule {}
