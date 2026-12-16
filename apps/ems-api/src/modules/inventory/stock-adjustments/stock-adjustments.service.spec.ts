import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { StockAdjustmentsService } from './stock-adjustments.service';
import { AdjustmentStatus, AdjustmentDirection, StockAdjustment } from './entities/stock-adjustment.entity';
import { StockAdjustmentLine } from './entities/stock-adjustment-line.entity';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { Lot } from '../item-lots/entities/lot.entity';

// [v227 -- Stock Adjustment Critical Defect Remediation, SA-1] This file
// covers the application-level guards StockAdjustmentsService already
// had (unchanged by SA-1's fix, which is purely a database-trigger
// correction) -- a plain fake repository/manager can assert these
// guards but cannot exercise the real Postgres trigger, so this is
// deliberately narrower than the SA-1 defect itself. See
// stock-adjustments.sa1-remediation.integration.spec.ts for the
// real-database trigger-level coverage this task's own Phase 3 requires
// ("do not claim trigger-level verification based only on mocked unit
// tests").
//
// [v229 update] Added the self-approval guard tests below -- the one new
// piece of application-level logic v229 introduced. createdBy is now
// part of every fixture adjustment, since the self-approval check reads
// it directly.
function makeService(options: { adjustment: { id: string; status: AdjustmentStatus; createdBy?: string } | null; saveError?: unknown }) {
  const saved: unknown[] = [];
  const repo = {
    findOne: async () => options.adjustment,
    save: async (entity: unknown) => {
      if (options.saveError) throw options.saveError;
      saved.push(entity);
      return entity;
    },
  };
  const dataSource = {
    getRepository: () => repo,
  } as never;
  const requestExpiryService = { expireStaleRequests: async () => {} } as never;
  const service = new StockAdjustmentsService(dataSource, requestExpiryService);
  return { service, saved };
}

test('approveAdjustment() rejects a non-pending adjustment without touching the database', async () => {
  const { service, saved } = makeService({ adjustment: { id: 'adj-1', status: AdjustmentStatus.APPROVED, createdBy: 'creator-1' } });
  await assert.rejects(() => service.approveAdjustment('adj-1', 'reviewer-1'), BadRequestException);
  assert.equal(saved.length, 0);
});

test('rejectAdjustment() rejects a non-pending adjustment without touching the database', async () => {
  const { service, saved } = makeService({ adjustment: { id: 'adj-1', status: AdjustmentStatus.REJECTED, createdBy: 'creator-1' } });
  await assert.rejects(() => service.rejectAdjustment('adj-1', 'reviewer-1'), BadRequestException);
  assert.equal(saved.length, 0);
});

test('approveAdjustment() throws NotFoundException for a missing adjustment', async () => {
  const { service } = makeService({ adjustment: null });
  await assert.rejects(() => service.approveAdjustment('missing', 'user-1'), NotFoundException);
});

test('rejectAdjustment() throws NotFoundException for a missing adjustment', async () => {
  const { service } = makeService({ adjustment: null });
  await assert.rejects(() => service.rejectAdjustment('missing', 'user-1'), NotFoundException);
});

test('approveAdjustment() on a pending adjustment, reviewed by someone other than its creator, sets status/reviewedBy/reviewedAt and saves once', async () => {
  const { service, saved } = makeService({ adjustment: { id: 'adj-1', status: AdjustmentStatus.PENDING, createdBy: 'creator-1' } });
  const result = await service.approveAdjustment('adj-1', 'reviewer-1');
  assert.equal(result.status, AdjustmentStatus.APPROVED);
  assert.equal(result.reviewedBy, 'reviewer-1');
  assert.ok(result.reviewedAt instanceof Date);
  assert.equal(saved.length, 1);
});

// [v229 -- Complete Stock Adjustment Authorization and Lifecycle
// Security Remediation], Section 4: the self-approval guard itself,
// isolated from the real database (see the integration spec for the
// real-DB version of this same scenario, including confirming no
// mutation occurred).
test('approveAdjustment() rejects self-approval with a stable error code, before saving anything', async () => {
  const { service, saved } = makeService({ adjustment: { id: 'adj-1', status: AdjustmentStatus.PENDING, createdBy: 'same-user' } });
  await assert.rejects(
    () => service.approveAdjustment('adj-1', 'same-user'),
    (error: unknown) => {
      assert.ok(error instanceof ForbiddenException);
      assert.equal((error.getResponse() as { errorCode?: string }).errorCode, 'STOCK_ADJUSTMENT_SELF_APPROVAL_FORBIDDEN');
      return true;
    },
  );
  assert.equal(saved.length, 0);
});

test('rejectAdjustment() does NOT block self-rejection -- a creator may withdraw their own pending adjustment', async () => {
  const { service, saved } = makeService({ adjustment: { id: 'adj-1', status: AdjustmentStatus.PENDING, createdBy: 'same-user' } });
  const result = await service.rejectAdjustment('adj-1', 'same-user');
  assert.equal(result.status, AdjustmentStatus.REJECTED);
  assert.equal(saved.length, 1);
});

// [Implement stock increase support, claude_prompt.txt] createAdjustment()'s
// own direction handling, isolated from the real database (see
// stock-adjustments.direction.integration.spec.ts for the real-trigger
// coverage of what happens AFTER create -- reservation skipped for
// increase, positive/negative ledger entries on approval). Harness shape
// matches this module's own existing requisitions-unit-cost-snapshot.spec.ts
// precedent: manager.getRepository(entity) keyed by entity class,
// dataSource.transaction(fn) just invoking fn(manager).
function makeCreateService(itemId: string, lotId: string) {
  const savedAdjustments: Record<string, unknown>[] = [];
  const savedLines: Record<string, unknown>[] = [];
  const adjustmentsRepo = {
    create: (value: Record<string, unknown>) => value,
    save: async (value: Record<string, unknown>) => {
      const saved = { ...value, id: 'adj-1' };
      savedAdjustments.push(saved);
      return saved;
    },
  };
  const linesRepo = {
    create: (value: Record<string, unknown>) => value,
    save: async (value: Record<string, unknown>) => {
      const saved = { ...value, id: `line-${savedLines.length + 1}` };
      savedLines.push(saved);
      return saved;
    },
  };
  const itemsRepo = { findOne: async () => ({ id: itemId }) };
  const lotsRepo = { findOne: async () => ({ id: lotId }) };
  const manager = {
    getRepository(entity: unknown) {
      if (entity === StockAdjustment) return adjustmentsRepo;
      if (entity === StockAdjustmentLine) return linesRepo;
      if (entity === InventoryItem) return itemsRepo;
      if (entity === Lot) return lotsRepo;
      throw new Error('Unexpected repository');
    },
  };
  const dataSource = {
    transaction: async (fn: (manager: unknown) => unknown) => fn(manager),
  };
  const requestExpiryService = { expireStaleRequests: async () => {} } as never;
  const service = new StockAdjustmentsService(dataSource as never, requestExpiryService);
  return { service, savedAdjustments };
}

test('createAdjustment(): an omitted direction defaults to DECREASE -- preserves existing API compatibility', async () => {
  const { service, savedAdjustments } = makeCreateService('item-1', 'lot-1');
  await service.createAdjustment(
    { reason: 'test', lines: [{ lotId: 'lot-1', partId: 'item-1', quantity: 1 }] } as never,
    'creator-1',
  );
  assert.equal(savedAdjustments.length, 1);
  assert.equal(savedAdjustments[0].direction, AdjustmentDirection.DECREASE);
});

test('createAdjustment(): an explicit DECREASE direction is passed straight through', async () => {
  const { service, savedAdjustments } = makeCreateService('item-1', 'lot-1');
  await service.createAdjustment(
    { reason: 'test', direction: AdjustmentDirection.DECREASE, lines: [{ lotId: 'lot-1', partId: 'item-1', quantity: 1 }] } as never,
    'creator-1',
  );
  assert.equal(savedAdjustments[0].direction, AdjustmentDirection.DECREASE);
});

test('createAdjustment(): an explicit INCREASE direction is passed straight through, not silently defaulted', async () => {
  const { service, savedAdjustments } = makeCreateService('item-1', 'lot-1');
  await service.createAdjustment(
    { reason: 'test', direction: AdjustmentDirection.INCREASE, lines: [{ lotId: 'lot-1', partId: 'item-1', quantity: 1 }] } as never,
    'creator-1',
  );
  assert.equal(savedAdjustments[0].direction, AdjustmentDirection.INCREASE);
});
