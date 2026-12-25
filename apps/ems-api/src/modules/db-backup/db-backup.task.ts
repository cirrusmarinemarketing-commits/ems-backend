import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { execFile } from 'child_process';
import { promises as fs } from 'fs';
import { join, resolve } from 'path';
import { promisify } from 'util';
import { toBangkokDateKey } from '../../common/bangkok-time.util';

const execFileAsync = promisify(execFile);

// Daily plain-SQL backup of the app database with pg_dump, at 00:00 Bangkok time.
// File: <BACKUP_DIR>/backup_YYYY-MM-DD.sql (Bangkok date). Old files are never deleted.
// BACKUP_DIR defaults to ./backups; PG_DUMP_PATH defaults to `pg_dump` on PATH.
@Injectable()
export class DbBackupTask {
  private readonly logger = new Logger(DbBackupTask.name);

  @Cron('0 0 * * *', { timeZone: 'Asia/Bangkok' })
  async handleCron() {
    try {
      await this.run();
    } catch (err) {
      this.logger.error(`Database backup failed: ${(err as Error).message}`);
    }
  }

  async run(): Promise<{ file: string; bytes: number }> {
    const dir = resolve(process.env.BACKUP_DIR || join(process.cwd(), 'backups'));
    await fs.mkdir(dir, { recursive: true });
    const file = join(dir, `backup_${toBangkokDateKey(new Date())}.sql`);
    // Dump to a temp name first so a failed run never leaves a half-written backup_*.sql.
    const tmp = `${file}.partial`;

    const env: NodeJS.ProcessEnv = { ...process.env, PGPASSWORD: process.env.DB_PASSWORD ?? '' };
    delete env.PGOPTIONS;
    try {
      await execFileAsync(
        process.env.PG_DUMP_PATH || 'pg_dump',
        [
          '--host', process.env.DB_HOST ?? 'localhost',
          '--port', process.env.DB_PORT ?? '5432',
          '--username', process.env.DB_USERNAME ?? 'postgres',
          '--format', 'plain',
          '--encoding', 'UTF8',
          '--no-password',
          '--file', tmp,
          process.env.DB_DATABASE ?? '',
        ],
        { env, maxBuffer: 10 * 1024 * 1024 },
      );
      await fs.rename(tmp, file);
    } catch (err) {
      await fs.rm(tmp, { force: true });
      throw err;
    }

    const { size } = await fs.stat(file);
    this.logger.log(`Database backup written: ${file} (${size} bytes)`);
    return { file, bytes: size };
  }
}
