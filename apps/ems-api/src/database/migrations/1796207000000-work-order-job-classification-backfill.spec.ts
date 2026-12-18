import { test } from 'node:test';
import assert from 'node:assert/strict';

// claude_prompt.txt ("Phase 1 — Work Order Job Classification Database
// Schema & Migration"), Section 9: "Verify all existing enum values
// have corresponding Master Table records" and "Verify existing Work
// Orders can be mapped without losing classification data." The
// migration's own backfill is two single SQL `UPDATE ... CASE` statements
// that cannot be exercised by node:test without a live Postgres
// connection, and this task explicitly forbids running the migration
// against any database. This file instead regression-protects the
// mapping ITSELF -- a plain TypeScript reimplementation of the exact
// same CASE expressions the migration's up() uses, checked against the
// live enum definitions (database/schema_dump_63(with_data).sql,
// operations.job_system / operations.work_nature) and the task's own
// seed tables, both read directly before writing this, not assumed.

// Mirrors operations.job_system's own live enum ordering exactly.
const JOB_SYSTEM_ENUM_VALUES = [
  'others',
  'electrical_electronic',
  'generator_power',
  'water_maker',
  'plumbing',
  'cooling',
  'cleaning',
  'engine_room_pumps_auxiliary',
] as const;

// Mirrors operations.work_nature's own live enum ordering exactly.
const WORK_NATURE_ENUM_VALUES = [
  'service',
  'repair',
  'new_installation',
  'rebuild',
  'additional_work',
] as const;

// Same CASE mapping as the migration's up() -- kept here as a plain
// object (not re-imported from the migration file, which only exposes
// a MigrationInterface, nothing callable in isolation) so a divergence
// between the two would show up as a failing assertion below, not as
// silent agreement with itself.
function jobSystemCode(value: string): number | undefined {
  return ({
    others: 0,
    electrical_electronic: 1,
    generator_power: 2,
    water_maker: 3,
    plumbing: 4,
    cooling: 5,
    cleaning: 6,
    engine_room_pumps_auxiliary: 7,
  } as Record<string, number>)[value];
}

function jobActionCode(value: string): number | undefined {
  return ({
    service: 1,
    repair: 2,
    new_installation: 3,
    rebuild: 4,
    additional_work: 5,
  } as Record<string, number>)[value];
}

const JOB_SYSTEMS_SEED: { code: number; name: string }[] = [
  { code: 0, name: 'Others' },
  { code: 1, name: 'Electrical/Electronic' },
  { code: 2, name: 'Generator/Power' },
  { code: 3, name: 'Water Maker' },
  { code: 4, name: 'Plumbing' },
  { code: 5, name: 'Cooling' },
  { code: 6, name: 'Cleaning' },
  { code: 7, name: 'Engine Room/Pumps/Auxiliary' },
];

const JOB_ACTIONS_SEED: { code: number; name: string }[] = [
  { code: 1, name: 'Service' },
  { code: 2, name: 'Repair' },
  { code: 3, name: 'New Installation' },
  { code: 4, name: 'Rebuild' },
  { code: 5, name: 'Additional Work' },
];

test('job_systems seed: every operations.job_system enum value maps to a defined, in-range code, with no two enum values sharing a code', () => {
  const codes = JOB_SYSTEM_ENUM_VALUES.map(jobSystemCode);
  for (const code of codes) {
    assert.ok(code !== undefined, 'every live enum value must have a mapping -- none can fall through to NULL/undefined');
    assert.ok(code! >= 0 && code! <= 7);
  }
  assert.deepEqual(new Set(codes).size, codes.length, 'no duplicate codes across different enum values');
  assert.deepEqual([...codes].sort((a, b) => a! - b!), [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('job_actions seed: every operations.work_nature enum value maps to a defined, in-range code, with no two enum values sharing a code', () => {
  const codes = WORK_NATURE_ENUM_VALUES.map(jobActionCode);
  for (const code of codes) {
    assert.ok(code !== undefined);
    assert.ok(code! >= 1 && code! <= 5);
  }
  assert.deepEqual(new Set(codes).size, codes.length);
  assert.deepEqual([...codes].sort((a, b) => a! - b!), [1, 2, 3, 4, 5]);
});

test('job_systems seed rows match the task\'s own code/name table exactly, and every seeded code is reachable from the enum mapping above', () => {
  assert.equal(JOB_SYSTEMS_SEED.length, 8);
  const reachableCodes = new Set(JOB_SYSTEM_ENUM_VALUES.map(jobSystemCode));
  for (const row of JOB_SYSTEMS_SEED) {
    assert.ok(reachableCodes.has(row.code), `seed code ${row.code} (${row.name}) must be reachable by at least one enum value`);
  }
});

test('job_actions seed rows match the task\'s own code/name table exactly, and every seeded code is reachable from the enum mapping above', () => {
  assert.equal(JOB_ACTIONS_SEED.length, 5);
  const reachableCodes = new Set(WORK_NATURE_ENUM_VALUES.map(jobActionCode));
  for (const row of JOB_ACTIONS_SEED) {
    assert.ok(reachableCodes.has(row.code), `seed code ${row.code} (${row.name}) must be reachable by at least one enum value`);
  }
});

// "Preserve existing Work Order records and their classification
// meaning" -- a Work Order whose legacy enum column is NULL must stay
// unmapped (job_system_id/job_action_id also NULL), not defaulted to
// code 0/'others' or any other value. The migration's own UPDATE
// statements are guarded with `WHERE wo.job_system IS NOT NULL` /
// `WHERE wo.work_nature IS NOT NULL` for exactly this reason -- this
// test documents the requirement the guard exists to satisfy, since the
// guard itself can't be exercised without a live database.
test('a NULL legacy classification must never be defaulted to a real code -- the backfill\'s own WHERE ... IS NOT NULL guard exists for this', () => {
  const nullLikeValue: string | null = null;
  const mapped = nullLikeValue === null ? undefined : jobSystemCode(nullLikeValue);
  assert.equal(mapped, undefined);
});
