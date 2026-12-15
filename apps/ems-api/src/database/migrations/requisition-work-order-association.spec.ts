import test from 'node:test';
import assert from 'node:assert/strict';
import { RequisitionWorkOrderAssociation1796194000000 } from '../migrations_applied/1796194000000-RequisitionWorkOrderAssociation';

test('Requisition Work Order migration adds nullable FK with SET NULL and index, and down removes only those objects', async () => {
  const statements: string[] = [];
  const runner = { query: async (sql: string) => { statements.push(sql); } };
  const migration = new RequisitionWorkOrderAssociation1796194000000();

  await migration.up(runner as never);
  assert.match(statements[0], /ADD COLUMN work_order_id uuid NULL/i);
  assert.match(statements[1], /REFERENCES operations\.work_orders\(id\)\s+ON DELETE SET NULL/i);
  assert.match(statements[2], /CREATE INDEX idx_requisitions_work_order_id/i);

  statements.length = 0;
  await migration.down(runner as never);
  assert.equal(statements.length, 3);
  assert.ok(statements.every((sql) => /requisitions|idx_requisitions_work_order_id/i.test(sql)));
});
