import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MaintenanceSchedule } from './entities/maintenance-schedule.entity';
import { MaintenanceScheduleController } from './maintenance.controller';
import { MaintenanceScheduleService } from './maintenance.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([MaintenanceSchedule, User]), AuthModule],
  controllers: [MaintenanceScheduleController],
  providers: [MaintenanceScheduleService],
  exports: [MaintenanceScheduleService],
})
export class MaintenanceScheduleModule {}
