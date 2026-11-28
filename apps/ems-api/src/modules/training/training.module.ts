import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TrainingRecord } from './entities/training-record.entity';
import { TrainingRecordController } from './training.controller';
import { TrainingRecordService } from './training.service';
import { CertificationModule } from './certifications/certifications.module';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([TrainingRecord, User]), CertificationModule, AuthModule],
  controllers: [TrainingRecordController],
  providers: [TrainingRecordService],
  exports: [TrainingRecordService],
})
export class TrainingRecordModule {}
