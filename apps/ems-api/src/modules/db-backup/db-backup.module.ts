import { Module } from '@nestjs/common';
import { DbBackupTask } from './db-backup.task';

@Module({
  providers: [DbBackupTask],
})
export class DbBackupModule {}
