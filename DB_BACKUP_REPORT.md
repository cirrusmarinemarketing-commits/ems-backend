## 2026-12-25 08:44:15 (Asia/Bangkok, UTC+7)

# Daily database backup (00:00 Asia/Bangkok)

## Owner decisions used
Runs on the Windows host (D:\IT_D, npm start); folder ems-backend/backups; plain .sql; old backups are never deleted.

## Changes (complete list)
1. NEW `apps/ems-api/src/modules/db-backup/db-backup.task.ts`
   - `@Cron('0 0 * * *', { timeZone: 'Asia/Bangkok' })` → `run()`; errors are caught and logged (the app keeps running).
   - `run()`: runs pg_dump (plain SQL, UTF8) against DB_HOST/DB_PORT/DB_USERNAME/DB_DATABASE from the environment, password passed as PGPASSWORD; PGOPTIONS is removed from the child environment.
   - Output: `<BACKUP_DIR>/backup_YYYY-MM-DD.sql` (Bangkok date). BACKUP_DIR default = `<working dir>/backups`. PG_DUMP_PATH default = `pg_dump` on PATH.
   - Writes to `backup_YYYY-MM-DD.sql.partial` first, renames on success, removes the partial file on failure. A second run on the same day overwrites that day's file.
2. NEW `apps/ems-api/src/modules/db-backup/db-backup.module.ts` (provider only, no HTTP route).
3. EDITED `apps/ems-api/src/app.module.ts`: 1 import line + `DbBackupModule` after `CostControlModule`.
4. EDITED `.gitignore`: added `backups/` (2 lines + blank line at the end).
5. EDITED `.env.example`: added BACKUP_DIR and PG_DUMP_PATH (example value `C:\Program Files\PostgreSQL\18\bin\pg_dump.exe`) at the end.
6. NEW this report file. Also prepended timestamp corrections to COST_CONTROL_REPORT.md and WORK_SESSIONS_MULTI_REPORT.md (see those files).
.env was not changed. No git commit.

## Required on the host
pg_dump is not on PATH on this machine (found at C:\Program Files\PostgreSQL\18\bin). On D:\IT_D, unless pg_dump is on PATH, add to .env:
PG_DUMP_PATH=C:\Program Files\PostgreSQL\18\bin\pg_dump.exe
Then restart the backend yourself (I did not touch the running :3000 process).

## Verified (run by me, on scratch databases only)
- `npx tsc --noEmit`: no errors.
- Scratch DB with a table containing Thai text; PGOPTIONS set to read-only on purpose: run() produced `backup_2026-12-25.sql`, containing the table and data.
- That file restored with psql into a second, empty scratch DB: 2 rows present.
- Same-day rerun: still one file (overwritten).
- Wrong PG_DUMP_PATH: run() throws, no .partial left; handleCron() logs the error and does not throw.
- Both scratch DBs dropped and the test backup folder removed afterwards.

## Not verified
- The 00:00 schedule actually firing inside the running app (cron registration through ScheduleModule.forRoot was not observed live).
- A backup of the real cirrus_db (size, duration) and running on the D:\IT_D host.
- Disk space: files are never deleted, so the folder grows by one full dump per day.
