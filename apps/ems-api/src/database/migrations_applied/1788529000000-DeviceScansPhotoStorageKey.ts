// claude_prompt.txt (v151 -- Storage Authorization + Attendance Photo
// Integration, §4): adds the single approved column
// (hr.device_scans.photo_storage_key) per the v150-approved design.
// Nullable, no default, no index -- v150's own Database Migration Plan
// §E concluded no index is necessary (the column is never a lookup/filter
// key in any existing query; it is write-once, read-alongside-the-row
// only). Purely additive: every existing row (fingerprint and app-sourced
// alike) gets NULL automatically, no backfill, no existing column/index/
// constraint/trigger touched. NOT executed by this task -- per claude_
// prompt.txt's own "Database migration execution is NOT authorized."
import { MigrationInterface, QueryRunner } from 'typeorm';

export class DeviceScansPhotoStorageKey1788529000000 implements MigrationInterface {
  name = 'DeviceScansPhotoStorageKey1788529000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE hr.device_scans ADD COLUMN photo_storage_key text;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE hr.device_scans DROP COLUMN photo_storage_key;
    `);
  }
}
