import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { SalesService } from './sales.service';

// claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2 Backend
// Workflow Implementation"), Part 4: same guard, same reasoning, same
// fake-repository precedent as
// requisitions/item-activation.service.spec.ts -- not a database
// integration test.
function makeService(options: { part: { id: string; unitPrice: string; isActive: boolean } | null }) {
  const savedLines: unknown[] = [];
  const itemsRepo = { findOne: async () => options.part };
  const salesRepo = {
    create: (data: unknown) => data,
    save: async (entity: unknown) => ({ id: 'sale-1', ...(entity as object) }),
  };
  const linesRepo = {
    create: (data: unknown) => data,
    save: async (entity: unknown) => {
      savedLines.push(entity);
      return { id: `line-${savedLines.length}`, ...(entity as object) };
    },
    findOne: async () => savedLines[savedLines.length - 1],
  };

  const repoByEntityName: Record<string, unknown> = {
    InventoryItem: itemsRepo,
    Sale: salesRepo,
    SaleLine: linesRepo,
  };

  const manager = { getRepository: (entity: { name: string }) => repoByEntityName[entity.name] };
  const dataSource = {
    transaction: async (fn: (manager: unknown) => Promise<unknown>) => fn(manager),
  } as never;
  const requestExpiryService = { expireStaleRequests: async () => {} } as never;

  const service = new SalesService(dataSource, requestExpiryService);
  return { service, savedLines };
}

test('createSale() rejects a line for a deactivated part, before any line is saved', async () => {
  const { service, savedLines } = makeService({ part: { id: 'part-1', unitPrice: '10.00', isActive: false } });
  await assert.rejects(
    () =>
      service.createSale(
        { customerName: 'Somchai', lines: [{ partId: 'part-1', quantity: 1 }] } as never,
        'user-1',
      ),
    (error: unknown) => {
      assert.ok(error instanceof BadRequestException);
      assert.equal((error.getResponse() as { errorCode?: string }).errorCode, 'PART_INACTIVE');
      return true;
    },
  );
  assert.equal(savedLines.length, 0);
});

test('createSale() allows a line for an active part, unchanged from before this round', async () => {
  const { service, savedLines } = makeService({ part: { id: 'part-1', unitPrice: '10.00', isActive: true } });
  await service.createSale(
    { customerName: 'Somchai', lines: [{ partId: 'part-1', quantity: 1 }] } as never,
    'user-1',
  );
  assert.equal(savedLines.length, 1);
});
