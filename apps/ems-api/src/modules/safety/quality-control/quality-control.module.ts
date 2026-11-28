import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QcInspection } from './entities/qc-inspection.entity';
import { QcInspectionController } from './quality-control.controller';
import { QcInspectionService } from './quality-control.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([QcInspection, User]), AuthModule],
  controllers: [QcInspectionController],
  providers: [QcInspectionService],
  exports: [QcInspectionService],
})
export class QcInspectionModule {}
