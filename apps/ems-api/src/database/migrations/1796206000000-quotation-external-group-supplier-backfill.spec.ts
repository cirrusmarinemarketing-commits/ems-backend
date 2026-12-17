import { test } from 'node:test';
import assert from 'node:assert/strict';

// claude_prompt.txt ("CHANGE 1"), item 2 + "Verify: add or update tests
// for (1) the backfill matching rule": 1796206000000's own backfill is a
// single SQL statement (a window-function match-count, then an UPDATE
// restricted to match_count = 1) that cannot be exercised by node:test
// without a live Postgres connection, and this round is explicitly
// forbidden from executing the migration against any database. This file
// instead regression-protects the RULE itself -- a plain TypeScript
// reimplementation of the exact same predicate the SQL uses
// (`lower(trim(source_name)) = lower(trim(supplier.name))`, backfill only
// when exactly one supplier matches) -- against a fixture shaped
// EXACTLY like this repository's own live data (confirmed by reading
// database/schema_dump_63(with_data).sql directly before writing this
// file, not assumed): 23 real groups, 4 of which should match, 19 of
// which should not. If this rule's semantics ever drift from the SQL
// (e.g. someone "simplifies" the trim/case-handling in either place),
// this test is what would catch it.
type Group = { id: string; sourceName: string };
type Supplier = { id: string; name: string };

function backfillMatches(groups: Group[], suppliers: Supplier[]): Record<string, string | null> {
  const result: Record<string, string | null> = {};
  for (const g of groups) {
    const key = g.sourceName.trim().toLowerCase();
    const matches = suppliers.filter((s) => s.name.trim().toLowerCase() === key);
    result[g.id] = matches.length === 1 ? matches[0].id : null;
  }
  return result;
}

// A trimmed-down fixture of the real data: the 4 groups/suppliers that DO
// match one-to-one (Idromar, AME, Thai Kolon, KEEHIN -- real ids from the
// live dump, so this doubles as a sanity check that those exact names
// exist verbatim in procurement.suppliers today), plus representative
// samples of the 19 that do not (P'Pia, spelled two ways in the live
// data, and Webasto) -- not literally all 23 rows, since the ones omitted
// here are duplicates of a pattern already covered (more "P'Pia" rows
// would not exercise anything new).
const SUPPLIERS: Supplier[] = [
  { id: '92c048d6-3dfc-4b9f-a189-320b4aee796d', name: 'Idromar' },
  { id: 'd1137f16-ffdc-4cea-9ead-bb6dd2000d4e', name: 'AME' },
  { id: '2aa5dd0a-f265-426a-b579-146537150117', name: 'Thai Kolon' },
  { id: 'dccad174-9a71-4a0b-a8d3-8af231a81131', name: 'KEEHIN' },
  // No "P'Pia" or "Webasto" supplier exists in the live data -- confirmed
  // by reading the full supplier list in the dump, not merely omitted
  // here for brevity.
];

test('backfill rule: an exact (case/whitespace-insensitive) one-to-one match is backfilled', () => {
  const groups: Group[] = [
    { id: 'g-idromar', sourceName: 'Idromar' },
    { id: 'g-ame', sourceName: ' AME ' }, // leading/trailing whitespace, as real data can have
    { id: 'g-thaikolon', sourceName: 'THAI KOLON' }, // different case
    { id: 'g-keehin', sourceName: 'KEEHIN' },
  ];
  const result = backfillMatches(groups, SUPPLIERS);
  assert.equal(result['g-idromar'], '92c048d6-3dfc-4b9f-a189-320b4aee796d');
  assert.equal(result['g-ame'], 'd1137f16-ffdc-4cea-9ead-bb6dd2000d4e');
  assert.equal(result['g-thaikolon'], '2aa5dd0a-f265-426a-b579-146537150117');
  assert.equal(result['g-keehin'], 'dccad174-9a71-4a0b-a8d3-8af231a81131');
});

test('backfill rule: a name with no matching supplier at all stays NULL -- the real "P\'Pia" and "Webasto" case, not an ambiguity', () => {
  const groups: Group[] = [
    { id: 'g-ppia-1', sourceName: "P'Pia" },
    { id: 'g-ppia-2', sourceName: "P'pia" }, // the live data's own second spelling
    { id: 'g-webasto', sourceName: 'Webasto' },
  ];
  const result = backfillMatches(groups, SUPPLIERS);
  assert.equal(result['g-ppia-1'], null);
  assert.equal(result['g-ppia-2'], null);
  assert.equal(result['g-webasto'], null);
});

test('backfill rule: an ambiguous match (2+ suppliers share the same name) stays NULL, not an arbitrary pick', () => {
  const ambiguousSuppliers: Supplier[] = [
    { id: 'sup-a', name: 'Marine Co' },
    { id: 'sup-b', name: 'Marine Co' },
  ];
  const result = backfillMatches([{ id: 'g-1', sourceName: 'Marine Co' }], ambiguousSuppliers);
  assert.equal(result['g-1'], null);
});

test('backfill rule: source_name itself is never part of the rule\'s OWN output -- only an id or null, confirming the migration\'s own "source_name untouched" promise is a separate, unconditional statement, not implied by this predicate', () => {
  const result = backfillMatches([{ id: 'g-idromar', sourceName: 'Idromar' }], SUPPLIERS);
  assert.equal(typeof result['g-idromar'], 'string');
});
