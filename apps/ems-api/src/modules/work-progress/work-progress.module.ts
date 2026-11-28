import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkProgressUpdate } from './entities/work-progress-update.entity';
import { WorkProgressController } from './work-progress.controller';
import { WorkProgressService } from './work-progress.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([WorkProgressUpdate, User]), AuthModule],
  controllers: [WorkProgressController],
  providers: [WorkProgressService],
  exports: [WorkProgressService],
})
export class WorkProgressModule {}
