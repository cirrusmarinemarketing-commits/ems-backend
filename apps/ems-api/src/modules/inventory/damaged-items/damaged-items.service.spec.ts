import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DamagedItemsService } from './damaged-items.service';
import { DamagedItemStatus } from './entities/damaged-item.entity';

// claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2 Backend
// Workflow Implementation"), Part 4 (Phase 2 test requirements): covers
// the application-level guards markGood()/deactivate() already have
// ("damaged inventory can be changed to good by an authorized user",
// "damaged inventory can be deactivated by an authorized user",
// "unauthorized status changes are rejected", "status history records
// the actor and timestamp") using a plain fake manager/repository --
// same precedent as stock-adjustments.service.spec.ts. This is
// DELIBERATELY NARROWER than the real behavior: a fake repository
// cannot exercise Postgres's actual row lock
// (`lock: { mode: 'pessimistic_write' }`), the actual stock_ledger
// INSERT, or the insert-only trigger that would reject a mutation --
// "do not claim database-backed behavior has been tested if no
// database integration test was actually run" (this task's own
// instruction). See this feature's implementation report for the full
// NOT TESTED list.
//
// "Unauthorized status changes are rejected" is NOT exercised by these
// tests either -- that is enforced one layer up, by
// DamagedItemsController's own @RequirePermission('damaged_items.manage')
// guard (a NestJS-level concern, not something DamagedItemsService
// itself decides), and by the fact that this service's own two methods
// require an authenticated actorUserId to even be called at all. No
// unit test for a NestJS guard decorator is written here, matching how
// this codebase's other services (e.g. stock-adjustments) don't
// re-test their own controllers' guards at the service layer either.
function makeService(options: {
  damagedItem: { id: string; status: DamagedItemStatus; partId: string; lotId: string; quantity: string; returnLineId: string } | null;
  part?: { id: string; isActive: boolean } | null;
  returnLine?: { id: string; returnId: string } | null;
}) {
  const savedDamagedItems: unknown[] = [];
  const savedHistory: unknown[] = [];
  const savedLedgerRows: unknown[] = [];

  const damagedItemRepo = {
    findOne: async () => options.damagedItem,
    save: async (entity: unknown) => {
      savedDamagedItems.push(entity);
      return entity;
    },
    find: async () => (options.damagedItem ? [options.damagedItem] : []),
  };
  const historyRepo = {
    create: (data: unknown) => data,
    save: async (entity: unknown) => {
      savedHistory.push(entity);
      return entity;
    },
    find: async () => [],
  };
  const inventoryItemRepo = {
    findOne: async () => (options.part === undefined ? { id: 'part-1', isActive: true } : options.part),
  };
  const returnLineLookups: unknown[] = [];
  const returnLineRepo = {
    findOne: async () => {
      returnLineLookups.push(null);
      return options.returnLine === undefined ? { id: 'rl-1', returnId: 'return-1' } : options.returnLine;
    },
  };
  const stockLedgerRepo = {
    create: (data: unknown) => data,
    save: async (entity: unknown) => {
      savedLedgerRows.push(entity);
      return entity;
    },
  };

  const repoByEntityName: Record<string, unknown> = {
    DamagedItem: damagedItemRepo,
    DamagedItemStatusHistory: historyRepo,
    InventoryItem: inventoryItemRepo,
    ReturnLine: returnLineRepo,
    StockLedger: stockLedgerRepo,
  };

  const manager = {
    getRepository: (entity: { name: string }) => repoByEntityName[entity.name],
  };

  const dataSource = {
    getRepository: (entity: { name: string }) => repoByEntityName[entity.name],
    transaction: async (fn: (manager: unknown) => Promise<unknown>) => fn(manager),
    manager: { query: async () => [] },
  } as never;

  const service = new DamagedItemsService(dataSource);
  return { service, savedDamagedItems, savedHistory, savedLedgerRows, returnLineLookups };
}

test('markGood() throws NotFoundException for a missing damaged item', async () => {
  const { service } = makeService({ damagedItem: null });
  await assert.rejects(() => service.markGood('missing', 'user-1'), NotFoundException);
});

test('markGood() rejects a non-damaged item (already good) without posting a ledger row or saving', async () => {
  const { service, savedDamagedItems, savedLedgerRows } = makeService({
    damagedItem: { id: 'd-1', status: DamagedItemStatus.GOOD, partId: 'part-1', lotId: 'lot-1', quantity: '2.000', returnLineId: 'rl-1' },
  });
  await assert.rejects(
    () => service.markGood('d-1', 'user-1'),
    (error: unknown) => {
      assert.ok(error instanceof BadRequestException);
      assert.equal((error.getResponse() as { errorCode?: string }).errorCode, 'DAMAGED_ITEM_NOT_DAMAGED');
      return true;
    },
  );
  assert.equal(savedDamagedItems.length, 0);
  assert.equal(savedLedgerRows.length, 0);
});

test('markGood() rejects a non-damaged item (already deactivated) without posting a ledger row or saving', async () => {
  const { service, savedDamagedItems, savedLedgerRows } = makeService({
    damagedItem: { id: 'd-1', status: DamagedItemStatus.DEACTIVATED, partId: 'part-1', lotId: 'lot-1', quantity: '2.000', returnLineId: 'rl-1' },
  });
  await assert.rejects(() => service.markGood('d-1', 'user-1'), BadRequestException);
  assert.equal(savedDamagedItems.length, 0);
  assert.equal(savedLedgerRows.length, 0);
});

test('markGood() rejects when the part is deactivated, without posting a ledger row or saving', async () => {
  const { service, savedDamagedItems, savedLedgerRows } = makeService({
    damagedItem: { id: 'd-1', status: DamagedItemStatus.DAMAGED, partId: 'part-1', lotId: 'lot-1', quantity: '2.000', returnLineId: 'rl-1' },
    part: { id: 'part-1', isActive: false },
  });
  await assert.rejects(
    () => service.markGood('d-1', 'user-1'),
    (error: unknown) => {
      assert.ok(error instanceof BadRequestException);
      assert.equal((error.getResponse() as { errorCode?: string }).errorCode, 'DAMAGED_ITEM_PART_INACTIVE');
      return true;
    },
  );
  assert.equal(savedDamagedItems.length, 0);
  assert.equal(savedLedgerRows.length, 0);
});

// claude_prompt.txt ("v232-R1 -- Automatic Stock-Credit Remark + Final
// Backend Review"), Part 1, item 7: "apply consistent behavior wherever
// the withholding decision occurs, including... markGood() where
// applicable." Reviewed and found that markGood() needs no automatic-
// remark logic of its own, unlike the trigger's 'good' branch -- this
// test is the evidence for that conclusion: when the part is inactive,
// markGood() never even reaches the ReturnLine lookup (the only
// return-line-adjacent read it performs), confirming there is no
// return_lines row this rejection path could silently mutate in the
// first place. The rejection itself (BadRequestException,
// DAMAGED_ITEM_PART_INACTIVE) is the only "explanation" produced, and it
// reaches the caller synchronously -- nothing is left in a
// silently-withheld, persisted state the way the trigger's 'good'
// branch is.
test('markGood() rejection for an inactive part never touches ReturnLine -- there is nothing for it to silently withhold a remark on', async () => {
  const { service, returnLineLookups } = makeService({
    damagedItem: { id: 'd-1', status: DamagedItemStatus.DAMAGED, partId: 'part-1', lotId: 'lot-1', quantity: '2.000', returnLineId: 'rl-1' },
    part: { id: 'part-1', isActive: false },
  });
  await assert.rejects(() => service.markGood('d-1', 'user-1'), BadRequestException);
  assert.equal(returnLineLookups.length, 0);
});

test('markGood() on a damaged item with an active part posts exactly one ledger row, saves the item as good, and records history with the actor', async () => {
  const { service, savedDamagedItems, savedHistory, savedLedgerRows } = makeService({
    damagedItem: { id: 'd-1', status: DamagedItemStatus.DAMAGED, partId: 'part-1', lotId: 'lot-1', quantity: '2.000', returnLineId: 'rl-1' },
    part: { id: 'part-1', isActive: true },
    returnLine: { id: 'rl-1', returnId: 'return-1' },
  });
  const result = await service.markGood('d-1', 'user-1');

  assert.equal(result.status, DamagedItemStatus.GOOD);
  assert.equal(savedLedgerRows.length, 1);
  assert.deepEqual(savedLedgerRows[0], {
    partId: 'part-1',
    lotId: 'lot-1',
    movementType: 'return',
    quantity: '2.000',
    sourceDocumentType: 'return',
    sourceDocumentId: 'return-1',
    sourceDocumentLineId: 'rl-1',
    actor: 'user-1',
  });
  assert.equal(savedDamagedItems.length, 1);
  assert.equal(savedHistory.length, 1);
  assert.deepEqual(savedHistory[0], {
    damagedItemId: 'd-1',
    fromStatus: DamagedItemStatus.DAMAGED,
    toStatus: DamagedItemStatus.GOOD,
    changedBy: 'user-1',
  });
});

test('deactivate() throws NotFoundException for a missing damaged item', async () => {
  const { service } = makeService({ damagedItem: null });
  await assert.rejects(() => service.deactivate('missing', 'user-1'), NotFoundException);
});

test('deactivate() rejects a non-damaged item (already good) without saving', async () => {
  const { service, savedDamagedItems, savedHistory } = makeService({
    damagedItem: { id: 'd-1', status: DamagedItemStatus.GOOD, partId: 'part-1', lotId: 'lot-1', quantity: '2.000', returnLineId: 'rl-1' },
  });
  await assert.rejects(
    () => service.deactivate('d-1', 'user-1'),
    (error: unknown) => {
      assert.ok(error instanceof BadRequestException);
      assert.equal((error.getResponse() as { errorCode?: string }).errorCode, 'DAMAGED_ITEM_NOT_DAMAGED');
      return true;
    },
  );
  assert.equal(savedDamagedItems.length, 0);
  assert.equal(savedHistory.length, 0);
});

test('deactivate() on a damaged item saves it as deactivated and records history with the actor -- no ledger row is ever posted', async () => {
  const { service, savedDamagedItems, savedHistory, savedLedgerRows } = makeService({
    damagedItem: { id: 'd-1', status: DamagedItemStatus.DAMAGED, partId: 'part-1', lotId: 'lot-1', quantity: '2.000', returnLineId: 'rl-1' },
  });
  const result = await service.deactivate('d-1', 'user-1');

  assert.equal(result.status, DamagedItemStatus.DEACTIVATED);
  assert.equal(savedDamagedItems.length, 1);
  assert.equal(savedLedgerRows.length, 0);
  assert.equal(savedHistory.length, 1);
  assert.deepEqual(savedHistory[0], {
    damagedItemId: 'd-1',
    fromStatus: DamagedItemStatus.DAMAGED,
    toStatus: DamagedItemStatus.DEACTIVATED,
    changedBy: 'user-1',
  });
});
