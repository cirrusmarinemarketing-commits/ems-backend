import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SafetyIncident } from './entities/safety-incident.entity';
import { SafetyIncidentController } from './safety.controller';
import { SafetyIncidentService } from './safety.service';
import { QcInspectionModule } from './quality-control/quality-control.module';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([SafetyIncident, User]), QcInspectionModule, AuthModule],
  controllers: [SafetyIncidentController],
  providers: [SafetyIncidentService],
  exports: [SafetyIncidentService],
})
export class SafetyIncidentModule {}
