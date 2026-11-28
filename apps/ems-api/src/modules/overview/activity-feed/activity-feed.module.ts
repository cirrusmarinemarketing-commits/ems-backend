import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityLogEntry } from './entities/activity-log-entry.entity';
import { ActivityLogEntryController } from './activity-feed.controller';
import { ActivityLogEntryService } from './activity-feed.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ActivityLogEntry, User]), AuthModule],
  controllers: [ActivityLogEntryController],
  providers: [ActivityLogEntryService],
  exports: [ActivityLogEntryService],
})
export class ActivityLogEntryModule {}
