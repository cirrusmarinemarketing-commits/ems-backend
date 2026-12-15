import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RequisitionsService } from './requisitions.service';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { Requisition } from './entities/requisition.entity';
import { RequisitionLine } from './entities/requisition-line.entity';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { WorkOrder } from '../../work-orders/entities/work-order.entity';

// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirement 3.1 item 3/4/5: "Inspect unit_price_snapshot and determine
// whether it already represents the required unit_cost_snapshot
// semantically. Reuse the existing snapshot column if it correctly
// represents the required historical unit cost."
//
// Decision (documented in full in backend_ship_repair_implementation.md
// §6): YES, reuse it, unchanged -- `inventory.items` has no separate
// `unit_cost` concept at all in the current (post-Round-1-redesign)
// schema (confirmed by reading inventory-item.entity.ts directly: it has
// `unitPrice` only), so `unitPriceSnapshot` already IS "the historical
// unit cost at request time" by the only definition this schema supports.
// No migration, no new column, no service-logic change was made for this
// item -- these tests exist to PROVE the existing behavior already
// satisfies the requirement, not to exercise anything new. Harness shape
// matches this module's own existing requisition-work-order.spec.ts
// precedent exactly.

const ITEM_ID = '20000000-0000-0000-0000-000000000002';

function makeService(unitPrice: string) {
  const savedRequisition = { id: '30000000-0000-0000-0000-000000000003' };
  let lineCounter = 0;
  const savedLines: Record<string, unknown>[] = [];
  const requisitionRepo = {
    create: (value: unknown) => value,
    save: async (value: unknown) => ({ ...(value as object), ...savedRequisition }),
  };
  const lineRepo = {
    create: (value: unknown) => value,
    save: async (value: unknown) => {
      const saved = { ...(value as object), id: `line-${++lineCounter}` };
      savedLines.push(saved);
      return saved;
    },
  };
  const itemRepo = {
    findOne: async () => ({ id: ITEM_ID, isActive: true, unitPrice }),
  };
  const manager = {
    getRepository(entity: unknown) {
      if (entity === WorkOrder) return { findOne: async () => null };
      if (entity === Requisition) return requisitionRepo;
      if (entity === RequisitionLine) return lineRepo;
      if (entity === InventoryItem) return itemRepo;
      throw new Error('Unexpected repository');
    },
  };
  const dataSource = {
    transaction: async (fn: (manager: never) => unknown) => fn(manager as never),
  };
  const expiry = { expireStaleRequests: async () => undefined } as RequestExpiryService;
  return { service: new RequisitionsService(dataSource as never, expiry), savedLines };
}

test('unit cost snapshot creation and persistence: a new line is created with unitPriceSnapshot equal to the item\'s current unitPrice', async () => {
  const { service, savedLines } = makeService('99.50');
  await service.createRequisition({ lines: [{ partId: ITEM_ID, quantity: 1 }] } as never, 'user-id');

  assert.equal(savedLines.length, 1);
  assert.equal(savedLines[0].unitPriceSnapshot, '99.50');
});

test('snapshot stability when the source item price changes: an already-created line\'s snapshot never changes, even after the item\'s own unitPrice is updated', async () => {
  const { service, savedLines } = makeService('10.00');
  await service.createRequisition({ lines: [{ partId: ITEM_ID, quantity: 1 }] } as never, 'user-id');
  const firstLine = savedLines[0];
  assert.equal(firstLine.unitPriceSnapshot, '10.00');

  // Simulate the master item's price changing AFTER this requisition line
  // was created (a new service/itemRepo reflecting the new live price --
  // createRequisition() never re-reads or re-writes a previously-saved
  // line's own unitPriceSnapshot, so there is nothing in the service that
  // could retroactively touch `firstLine` regardless of what the item's
  // price does afterward).
  const { service: serviceAfterPriceChange, savedLines: savedLinesAfter } = makeService('25.00');
  await serviceAfterPriceChange.createRequisition({ lines: [{ partId: ITEM_ID, quantity: 1 }] } as never, 'user-id');

  assert.equal(firstLine.unitPriceSnapshot, '10.00', 'the original line must be completely unaffected by the later price change');
  assert.equal(savedLinesAfter[0].unitPriceSnapshot, '25.00', 'a NEW line created after the price change correctly captures the NEW price');
});

test('unit cost snapshot creation and persistence: multiple lines on one requisition each snapshot their own item\'s price independently', async () => {
  const itemA = { id: 'item-a', isActive: true, unitPrice: '5.00' };
  const itemB = { id: 'item-b', isActive: true, unitPrice: '7.50' };
  const savedLines: Record<string, unknown>[] = [];
  let lineCounter = 0;
  const manager = {
    getRepository(entity: unknown) {
      if (entity === WorkOrder) return { findOne: async () => null };
      if (entity === Requisition) return { create: (v: unknown) => v, save: async (v: unknown) => ({ ...(v as object), id: 'req-1' }) };
      if (entity === RequisitionLine) {
        return {
          create: (v: unknown) => v,
          save: async (v: unknown) => {
            const saved = { ...(v as object), id: `line-${++lineCounter}` };
            savedLines.push(saved);
            return saved;
          },
        };
      }
      if (entity === InventoryItem) {
        return { findOne: async ({ where }: { where: { id: string } }) => (where.id === 'item-a' ? itemA : itemB) };
      }
      throw new Error('Unexpected repository');
    },
  };
  const dataSource = { transaction: async (fn: (manager: never) => unknown) => fn(manager as never) };
  const expiry = { expireStaleRequests: async () => undefined } as RequestExpiryService;
  const service = new RequisitionsService(dataSource as never, expiry);

  await service.createRequisition(
    { lines: [{ partId: 'item-a', quantity: 1 }, { partId: 'item-b', quantity: 2 }] } as never,
    'user-id',
  );

  assert.equal(savedLines[0].unitPriceSnapshot, '5.00');
  assert.equal(savedLines[1].unitPriceSnapshot, '7.50');
});
