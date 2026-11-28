import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AttendanceRecord } from './entities/attendance-record.entity';
import { AttendanceRecordController } from './attendance.controller';
import { AttendanceRecordService } from './attendance.service';
import { ClockAttendanceModule } from './clock/clock.module';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AttendanceRecord, User]), ClockAttendanceModule, AuthModule],
  controllers: [AttendanceRecordController],
  providers: [AttendanceRecordService],
  exports: [AttendanceRecordService],
})
export class AttendanceRecordModule {}
