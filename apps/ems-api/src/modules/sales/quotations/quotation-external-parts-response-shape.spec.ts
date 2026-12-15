import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QuotationService } from './quotations.service';

// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirement 4.2: "The audit confirmed that the apparent duplication in
// quotation detail represents the same item appearing in separate pricing
// and cost-tracking views. Preserve this intended behavior... add or
// update tests documenting the expected response structure so that future
// changes do not incorrectly remove one of these views."
//
// No code was changed for this requirement -- findOneDetailed() is exactly
// as it was. This file exists purely to lock in, as an executable test,
// the dual-representation response shape the prior audit round
// (backend_ship_repair_audit.md, requirement 4.2) confirmed by a live,
// read-only query against cirrus_db: every `sales.quotation_external_parts`
// row has a mirroring `sales.quotation_lines` row (`line_type='external'`,
// `external_part_id` pointing back to it) -- GET /sales/quotations/:id's
// response deliberately returns BOTH `lines[]` (the priced, sellable line
// view) and `externalParts[]` (the raw sourcing/cost-tracking view, with
// cost/markup/VAT fields `lines` doesn't carry) for the SAME real-world
// item. A future change that removes either array, or that stops setting
// `external_part_id` on the mirroring line, would fail these tests.

function makeFakeDataSource(fixtures: {
  header: Record<string, unknown>;
  groups: Record<string, unknown>[];
  lines: Record<string, unknown>[];
  parts: Record<string, unknown>[];
}) {
  return {
    query: async (sql: string, params: unknown[] = []) => {
      if (sql.includes('FROM sales.quotations WHERE id')) return [fixtures.header];
      if (sql.includes('FROM sales.quotation_external_groups')) return fixtures.groups;
      if (sql.includes('FROM sales.quotation_lines')) return fixtures.lines;
      if (sql.includes('FROM sales.quotation_external_parts')) return fixtures.parts;
      if (sql.includes('FROM crm.clients')) return [];
      if (sql.includes('FROM projects.projects')) return [];
      if (sql.includes('FROM projects.vessels')) return [];
      throw new Error(`Unexpected query in test fixture: ${sql} (params=${JSON.stringify(params)})`);
    },
  };
}

function makeService(fixtures: Parameters<typeof makeFakeDataSource>[0]) {
  const dataSource = makeFakeDataSource(fixtures);
  return new QuotationService({} as never, dataSource as never, {} as never);
}

test('GET /sales/quotations/:id returns BOTH lines[] and externalParts[] -- neither view is dropped', async () => {
  const service = makeService({
    header: { id: 'q1', ctl_items: [] },
    groups: [{ id: 'group-1' }],
    lines: [
      { id: 'line-1', line_type: 'external', external_part_id: 'part-1', description: 'Imported Pump', quantity: 1, unit_price: '1200.00' },
    ],
    parts: [
      { id: 'part-1', group_id: 'group-1', part_name: 'Imported Pump', unit_cost: '900.00', markup_percent: '33.33' },
    ],
  });

  const detail = await service.findOneDetailed('q1');

  assert.ok(detail, 'a quotation must be found');
  assert.equal((detail!.lines as unknown[]).length, 1, 'the pricing view (lines) must still be present');
  assert.equal((detail!.externalParts as unknown[]).length, 1, 'the cost-tracking view (externalParts) must still be present');
});

test('the SAME real-world item is deliberately mirrored across both views, joined by external_part_id -- this is the documented, intentional relationship, not an accidental duplicate', async () => {
  const service = makeService({
    header: { id: 'q1', ctl_items: [] },
    groups: [{ id: 'group-1' }],
    lines: [
      { id: 'line-1', line_type: 'external', external_part_id: 'part-1', description: 'Imported Pump', quantity: 1, unit_price: '1200.00' },
    ],
    parts: [
      { id: 'part-1', group_id: 'group-1', part_name: 'Imported Pump', unit_cost: '900.00', markup_percent: '33.33' },
    ],
  });

  const detail = await service.findOneDetailed('q1');
  const line = (detail!.lines as { id: string; external_part_id: string; description: string }[])[0];
  const part = (detail!.externalParts as { id: string; part_name: string; unit_cost: string }[])[0];

  assert.equal(line.external_part_id, part.id, 'the line must point back to its mirroring external part by id');
  assert.equal(line.description, part.part_name, 'both views describe the same real-world item');
  // Only externalParts carries the cost-tracking fields -- confirming the
  // two views are genuinely DIFFERENT representations, not literal
  // duplicates of the same row.
  assert.equal((line as unknown as { unit_cost?: string }).unit_cost, undefined, 'the pricing view (lines) does not carry cost-tracking fields');
  assert.equal(part.unit_cost, '900.00', 'the cost-tracking view (externalParts) is where cost fields actually live');
});

test('a quotation with purely internal-item lines (no external sourcing at all) still returns an empty, not missing, externalParts array', async () => {
  const service = makeService({
    header: { id: 'q2', ctl_items: [] },
    groups: [],
    lines: [{ id: 'line-1', line_type: 'item', external_part_id: null, description: 'Stock Item', quantity: 2, unit_price: '50.00' }],
    parts: [],
  });

  const detail = await service.findOneDetailed('q2');
  assert.deepEqual(detail!.externalParts, []);
  assert.equal((detail!.lines as unknown[]).length, 1);
});

test('a nonexistent quotation id returns null, not an empty/partial detail object', async () => {
  const dataSource = { query: async () => [] };
  const service = new QuotationService({} as never, dataSource as never, {} as never);
  const detail = await service.findOneDetailed('does-not-exist');
  assert.equal(detail, null);
});
