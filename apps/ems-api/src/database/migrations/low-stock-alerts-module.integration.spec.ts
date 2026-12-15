import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DataSource } from 'typeorm';
import { LowStockAlertsModule1796185000000 } from '../migrations_applied/1796185000000-LowStockAlertsModule';

// claude_prompt.txt ("v235 -- Low-Stock Email Alerts Implementation",
// "§3 Database Implementation"): calls migration.up(queryRunner)/
// down(queryRunner) directly against a disposable scratch database, same
// established pattern as
// inventory-item-activation-reorder-point-rollback.integration.spec.ts.
// This migration creates genuinely new tables (none pre-exist under any
// other name), so there is no column-level rollback-safety bookkeeping
// to verify here -- just that up() creates everything correctly, down()
// removes exactly what it created, and up() again is clean.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;

before(async () => {
  if (SKIP) return;
  dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

async function tablesExist(): Promise<boolean> {
  const rows: { exists: boolean }[] = await dataSource.query(`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'inventory' AND table_name = 'low_stock_alert_recipients'
    ) AS exists
  `);
  return rows[0].exists;
}

test('up(): creates all four tables, the module, and the permission with zero role grants', { skip: SKIP }, async () => {
  const migration = new LowStockAlertsModule1796185000000();
  const queryRunner = dataSource.createQueryRunner();
  await queryRunner.connect();

  // Clean slate: this migration may already be applied by the app's own
  // migration:run against this scratch database -- revert first if so,
  // so this test always observes a real up() from nothing.
  if (await tablesExist()) {
    await migration.down(queryRunner);
  }

  await migration.up(queryRunner);

  const tableNames: { table_name: string }[] = await queryRunner.query(`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'inventory' AND table_name LIKE 'low_stock_alert%'
    ORDER BY table_name
  `);
  assert.deepEqual(
    tableNames.map((r) => r.table_name),
    ['low_stock_alert_logs', 'low_stock_alert_recipients', 'low_stock_alert_settings', 'low_stock_alert_states'],
  );

  const [permission] = await queryRunner.query(`SELECT action, domain FROM core.permissions WHERE code = 'inventory.alerts.manage'`);
  assert.ok(permission, 'inventory.alerts.manage permission must exist');
  assert.equal(permission.domain, 'shared');

  const grants = await queryRunner.query(`
    SELECT rp.role_id FROM core.role_permissions rp
    JOIN core.permissions p ON p.id = rp.permission_id
    WHERE p.code = 'inventory.alerts.manage'
  `);
  assert.equal(grants.length, 0, 'this migration must not grant the permission to any role');

  const [settings] = await queryRunner.query(`SELECT is_enabled, interval_value, interval_unit, timezone FROM inventory.low_stock_alert_settings`);
  assert.equal(settings.is_enabled, false);
  assert.equal(settings.interval_value, 1);
  assert.equal(settings.interval_unit, 'day');
  assert.equal(settings.timezone, 'Asia/Bangkok');

  await queryRunner.release();
});

test('down(): removes exactly the four tables and the permission module, leaving no trace', { skip: SKIP }, async () => {
  const migration = new LowStockAlertsModule1796185000000();
  const queryRunner = dataSource.createQueryRunner();
  await queryRunner.connect();

  if (!(await tablesExist())) {
    await migration.up(queryRunner);
  }

  await migration.down(queryRunner);

  const remaining = await queryRunner.query(`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'inventory' AND table_name LIKE 'low_stock_alert%'
  `);
  assert.equal(remaining.length, 0);

  const [module] = await queryRunner.query(`SELECT 1 FROM core.modules WHERE code = 'low_stock_alerts'`);
  assert.equal(module, undefined);

  const [permission] = await queryRunner.query(`SELECT 1 FROM core.permissions WHERE code = 'inventory.alerts.manage'`);
  assert.equal(permission, undefined);

  // Leave the schema re-applied for any other test file in this run that
  // expects the feature's tables to already exist.
  await migration.up(queryRunner);
  await queryRunner.release();
});
