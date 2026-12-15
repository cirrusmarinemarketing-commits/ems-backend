import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DataSource } from 'typeorm';
import { InventoryItemActivationAndReorderPoint1796183000000 } from '../migrations_applied/1796183000000-InventoryItemActivationAndReorderPoint';

// [v231-R1 -- Migration Rollback Safety and Backend Regression Failure
// Investigation], Objective 1: exercises the migration's up()/down()
// methods directly (bypassing the TypeORM CLI's own migrations-history
// bookkeeping, which this test has no need to disturb) against the four
// required initial schema states, on a real scratch database. Calling
// the migration class's own methods, not re-implementing its SQL here,
// means this test fails the moment the migration's actual behavior
// regresses -- not just when some separately-maintained description of
// it does.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
const migration = new InventoryItemActivationAndReorderPoint1796183000000();

before(async () => {
  if (SKIP) return;
  dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    entities: [],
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

async function resetToBaseline(): Promise<void> {
  await dataSource.query(`
    ALTER TABLE inventory.items DROP COLUMN IF EXISTS is_active;
    ALTER TABLE inventory.items DROP COLUMN IF EXISTS reorder_point;
    DROP TABLE IF EXISTS inventory._migration_column_state_1796183000000;
  `);
}

async function columnInfo(column: string): Promise<{ is_nullable: string; column_default: string | null } | null> {
  const rows = await dataSource.query(
    `SELECT is_nullable, column_default FROM information_schema.columns
     WHERE table_schema = 'inventory' AND table_name = 'items' AND column_name = $1`,
    [column],
  );
  return rows[0] ?? null;
}

// [v231-R2 -- Final Verification] `ORDER BY id` makes this deterministic
// across repeated runs against the same persistent scratch database --
// v231-R1's report documented a once-observed collision where an
// unordered `LIMIT 1` picked the same physical row this file's own test
// and a different spec file's "every pre-existing row" check both
// happened to inspect. Still only a single representative row (this
// file's own concern is per-column rollback correctness, not fixture
// design), just a stable one.
async function pickItemId(): Promise<string> {
  const rows = await dataSource.query(`SELECT id FROM inventory.items ORDER BY id LIMIT 1`);
  return rows[0].id;
}

async function runUp(): Promise<void> {
  const qr = dataSource.createQueryRunner();
  await qr.connect();
  try {
    await migration.up(qr);
  } finally {
    await qr.release();
  }
}

async function runDown(): Promise<void> {
  const qr = dataSource.createQueryRunner();
  await qr.connect();
  try {
    await migration.down(qr);
  } finally {
    await qr.release();
  }
}

test(
  'State 1 (neither column exists): UP creates both NOT NULL with true/5 backfilled to every row; DOWN drops both (this migration owns them); UP again recreates cleanly',
  { skip: SKIP },
  async () => {
    await resetToBaseline();

    await runUp();
    let ia = await columnInfo('is_active');
    let rp = await columnInfo('reorder_point');
    assert.equal(ia!.is_nullable, 'NO');
    assert.ok(ia!.column_default!.includes('true'));
    assert.equal(rp!.is_nullable, 'NO');
    assert.ok(rp!.column_default!.startsWith('5'));

    const [{ count: iaCount }] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.items WHERE is_active IS DISTINCT FROM true`);
    assert.equal(Number(iaCount), 0);
    const [{ count: rpCount }] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.items WHERE reorder_point IS DISTINCT FROM 5`);
    assert.equal(Number(rpCount), 0);

    await runDown();
    ia = await columnInfo('is_active');
    rp = await columnInfo('reorder_point');
    assert.equal(ia, null, 'is_active must be dropped -- this migration created it in this scenario');
    assert.equal(rp, null, 'reorder_point must be dropped -- this migration created it in this scenario');

    await runUp();
    ia = await columnInfo('is_active');
    rp = await columnInfo('reorder_point');
    assert.equal(ia!.is_nullable, 'NO');
    assert.equal(rp!.is_nullable, 'NO');
  },
);

test(
  'State 2 (both columns exist, nullable, with a pre-existing non-default row): UP preserves the non-NULL row and backfills only NULLs; DOWN restores nullable/no-default and does NOT drop; UP again re-tightens without disturbing the preserved row',
  { skip: SKIP },
  async () => {
    await resetToBaseline();
    await dataSource.query(`ALTER TABLE inventory.items ADD COLUMN is_active boolean`);
    await dataSource.query(`ALTER TABLE inventory.items ADD COLUMN reorder_point numeric(12,3)`);

    const itemId = await pickItemId();
    await dataSource.query(`UPDATE inventory.items SET is_active = false, reorder_point = 12.500 WHERE id = $1`, [itemId]);
    // Every other item row is left NULL on both columns, so this same run
    // also exercises the NULL-only backfill.

    await runUp();

    const rowAfterUp = (
      await dataSource.query(`SELECT is_active, reorder_point::text AS reorder_point FROM inventory.items WHERE id = $1`, [itemId])
    )[0];
    assert.equal(rowAfterUp.is_active, false, 'UP must preserve the pre-existing non-NULL is_active value');
    assert.equal(rowAfterUp.reorder_point, '12.500', 'UP must preserve the pre-existing non-NULL reorder_point value');

    const [{ count: nullIaCount }] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.items WHERE is_active IS NULL`);
    assert.equal(Number(nullIaCount), 0, "UP must backfill every other row's NULL is_active to true");
    const [{ count: nullRpCount }] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.items WHERE reorder_point IS NULL`);
    assert.equal(Number(nullRpCount), 0, "UP must backfill every other row's NULL reorder_point to 5");

    let ia = await columnInfo('is_active');
    let rp = await columnInfo('reorder_point');
    assert.equal(ia!.is_nullable, 'NO');
    assert.equal(rp!.is_nullable, 'NO');

    await runDown();
    ia = await columnInfo('is_active');
    rp = await columnInfo('reorder_point');
    assert.ok(ia, 'is_active must NOT be dropped -- it pre-existed this migration');
    assert.ok(rp, 'reorder_point must NOT be dropped -- it pre-existed this migration');
    assert.equal(ia!.is_nullable, 'YES', 'DOWN must restore the original nullable state');
    assert.equal(ia!.column_default, null, 'DOWN must restore the original (absent) default');
    assert.equal(rp!.is_nullable, 'YES');
    assert.equal(rp!.column_default, null);

    const rowAfterDown = (
      await dataSource.query(`SELECT is_active, reorder_point::text AS reorder_point FROM inventory.items WHERE id = $1`, [itemId])
    )[0];
    assert.equal(rowAfterDown.is_active, false, 'DOWN must not touch pre-existing row data');
    assert.equal(rowAfterDown.reorder_point, '12.500');

    await runUp();
    ia = await columnInfo('is_active');
    rp = await columnInfo('reorder_point');
    assert.equal(ia!.is_nullable, 'NO');
    assert.equal(rp!.is_nullable, 'NO');
    const rowAfterUp2 = (
      await dataSource.query(`SELECT is_active, reorder_point::text AS reorder_point FROM inventory.items WHERE id = $1`, [itemId])
    )[0];
    assert.equal(rowAfterUp2.is_active, false);
    assert.equal(rowAfterUp2.reorder_point, '12.500');
  },
);

test(
  'State 3 (only is_active exists, nullable, pre-existing non-default row): UP preserves is_active, creates reorder_point fresh; DOWN restores is_active (not dropped) and drops only reorder_point (migration-created); UP again reapplies correctly',
  { skip: SKIP },
  async () => {
    await resetToBaseline();
    await dataSource.query(`ALTER TABLE inventory.items ADD COLUMN is_active boolean`);

    const itemId = await pickItemId();
    await dataSource.query(`UPDATE inventory.items SET is_active = false WHERE id = $1`, [itemId]);

    await runUp();

    const rowAfterUp = (await dataSource.query(`SELECT is_active, reorder_point::text AS reorder_point FROM inventory.items WHERE id = $1`, [itemId]))[0];
    assert.equal(rowAfterUp.is_active, false, 'UP must preserve the pre-existing non-NULL is_active value');
    assert.equal(rowAfterUp.reorder_point, '5.000', 'reorder_point is brand new -- every row, including this one, gets the 5 backfill');

    let ia = await columnInfo('is_active');
    let rp = await columnInfo('reorder_point');
    assert.equal(ia!.is_nullable, 'NO');
    assert.equal(rp!.is_nullable, 'NO');

    await runDown();
    ia = await columnInfo('is_active');
    rp = await columnInfo('reorder_point');
    assert.ok(ia, 'is_active must NOT be dropped -- it pre-existed this migration in this scenario');
    assert.equal(ia!.is_nullable, 'YES', 'DOWN must restore is_active to its original nullable state');
    assert.equal(rp, null, 'reorder_point must be dropped -- this migration created it in this scenario');

    const rowAfterDown = (await dataSource.query(`SELECT is_active FROM inventory.items WHERE id = $1`, [itemId]))[0];
    assert.equal(rowAfterDown.is_active, false, 'DOWN must not touch the preserved is_active row data');

    await runUp();
    ia = await columnInfo('is_active');
    rp = await columnInfo('reorder_point');
    assert.equal(ia!.is_nullable, 'NO');
    assert.equal(rp!.is_nullable, 'NO');
    const rowAfterUp2 = (await dataSource.query(`SELECT is_active FROM inventory.items WHERE id = $1`, [itemId]))[0];
    assert.equal(rowAfterUp2.is_active, false);
  },
);

test(
  'State 4 (only reorder_point exists, nullable, pre-existing non-default row): UP preserves reorder_point, creates is_active fresh; DOWN restores reorder_point (not dropped) and drops only is_active (migration-created); UP again reapplies correctly',
  { skip: SKIP },
  async () => {
    await resetToBaseline();
    await dataSource.query(`ALTER TABLE inventory.items ADD COLUMN reorder_point numeric(12,3)`);

    const itemId = await pickItemId();
    await dataSource.query(`UPDATE inventory.items SET reorder_point = 12.500 WHERE id = $1`, [itemId]);

    await runUp();

    const rowAfterUp = (await dataSource.query(`SELECT is_active, reorder_point::text AS reorder_point FROM inventory.items WHERE id = $1`, [itemId]))[0];
    assert.equal(rowAfterUp.reorder_point, '12.500', 'UP must preserve the pre-existing non-NULL reorder_point value');
    assert.equal(rowAfterUp.is_active, true, 'is_active is brand new -- every row, including this one, gets the true backfill');

    let ia = await columnInfo('is_active');
    let rp = await columnInfo('reorder_point');
    assert.equal(ia!.is_nullable, 'NO');
    assert.equal(rp!.is_nullable, 'NO');

    await runDown();
    ia = await columnInfo('is_active');
    rp = await columnInfo('reorder_point');
    assert.equal(ia, null, 'is_active must be dropped -- this migration created it in this scenario');
    assert.ok(rp, 'reorder_point must NOT be dropped -- it pre-existed this migration in this scenario');
    assert.equal(rp!.is_nullable, 'YES', 'DOWN must restore reorder_point to its original nullable state');

    const rowAfterDown = (await dataSource.query(`SELECT reorder_point::text AS reorder_point FROM inventory.items WHERE id = $1`, [itemId]))[0];
    assert.equal(rowAfterDown.reorder_point, '12.500', 'DOWN must not touch the preserved reorder_point row data');

    await runUp();
    ia = await columnInfo('is_active');
    rp = await columnInfo('reorder_point');
    assert.equal(ia!.is_nullable, 'NO');
    assert.equal(rp!.is_nullable, 'NO');
    const rowAfterUp2 = (await dataSource.query(`SELECT reorder_point::text AS reorder_point FROM inventory.items WHERE id = $1`, [itemId]))[0];
    assert.equal(rowAfterUp2.reorder_point, '12.500');
  },
);

// [v231-R2 -- Final Verification], Task 1: "Test against existing NOT
// NULL columns, custom defaults, and mixed schema states" -- distinct
// from States 2-4 above, which all start nullable. Here both columns
// already have the strictest possible pre-existing shape (NOT NULL, a
// custom, non-canonical default) -- the case where there are no NULLs
// to backfill at all, and where a careless `down()` restoring "nullable"
// unconditionally (instead of reading back what was actually recorded)
// would wrongly loosen a constraint that was never loose to begin with.
test(
  'State 5 (both columns pre-existing, already NOT NULL, with custom non-canonical defaults and real non-default data): UP preserves all data and leaves no NULLs to backfill; DOWN restores the exact original NOT NULL + custom default (not nullable, not dropped); UP again re-applies the canonical default without disturbing data',
  { skip: SKIP },
  async () => {
    await resetToBaseline();
    await dataSource.query(`ALTER TABLE inventory.items ADD COLUMN is_active boolean NOT NULL DEFAULT false`);
    await dataSource.query(`ALTER TABLE inventory.items ADD COLUMN reorder_point numeric(12,3) NOT NULL DEFAULT 10`);

    const itemId = await pickItemId();
    await dataSource.query(`UPDATE inventory.items SET is_active = false, reorder_point = 20.750 WHERE id = $1`, [itemId]);

    const [{ count: totalBefore }] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.items`);

    await runUp();

    const rowAfterUp = (await dataSource.query(`SELECT is_active, reorder_point::text AS reorder_point FROM inventory.items WHERE id = $1`, [itemId]))[0];
    assert.equal(rowAfterUp.is_active, false, 'UP must preserve the pre-existing non-default is_active value');
    assert.equal(rowAfterUp.reorder_point, '20.750', 'UP must preserve the pre-existing non-default reorder_point value');

    let ia = await columnInfo('is_active');
    let rp = await columnInfo('reorder_point');
    assert.equal(ia!.is_nullable, 'NO', 'already NOT NULL -- UP must not change that');
    assert.ok(ia!.column_default!.includes('true'), 'UP always sets the canonical default going forward, regardless of the prior custom default');
    assert.equal(rp!.is_nullable, 'NO');
    assert.ok(rp!.column_default!.startsWith('5'));

    await runDown();
    ia = await columnInfo('is_active');
    rp = await columnInfo('reorder_point');
    assert.ok(ia, 'is_active must NOT be dropped -- it pre-existed this migration');
    assert.ok(rp, 'reorder_point must NOT be dropped -- it pre-existed this migration');
    assert.equal(ia!.is_nullable, 'NO', 'DOWN must restore the original NOT NULL -- it was never nullable, so DOWN must not loosen it');
    assert.ok(ia!.column_default!.includes('false'), 'DOWN must restore the original custom default (false), not the canonical one (true)');
    assert.equal(rp!.is_nullable, 'NO');
    assert.ok(rp!.column_default!.startsWith('10'), 'DOWN must restore the original custom default (10), not the canonical one (5)');

    const rowAfterDown = (await dataSource.query(`SELECT is_active, reorder_point::text AS reorder_point FROM inventory.items WHERE id = $1`, [itemId]))[0];
    assert.equal(rowAfterDown.is_active, false, 'DOWN must not touch pre-existing row data');
    assert.equal(rowAfterDown.reorder_point, '20.750');

    const [{ count: totalAfterDown }] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.items`);
    assert.equal(totalAfterDown, totalBefore, 'DOWN must not have deleted or added any rows');

    const bookkeepingExists = await dataSource.query(`SELECT to_regclass('inventory._migration_column_state_1796183000000') AS reg`);
    assert.equal(bookkeepingExists[0].reg, null, 'the bookkeeping table must be fully cleaned up once both columns are processed by DOWN');

    await runUp();
    ia = await columnInfo('is_active');
    rp = await columnInfo('reorder_point');
    assert.equal(ia!.is_nullable, 'NO');
    assert.equal(rp!.is_nullable, 'NO');
    const rowAfterUp2 = (await dataSource.query(`SELECT is_active, reorder_point::text AS reorder_point FROM inventory.items WHERE id = $1`, [itemId]))[0];
    assert.equal(rowAfterUp2.is_active, false, 'data must still be untouched after a second UP');
    assert.equal(rowAfterUp2.reorder_point, '20.750');
  },
);
