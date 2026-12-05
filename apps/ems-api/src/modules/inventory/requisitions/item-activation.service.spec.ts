import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { RequisitionsService } from './requisitions.service';
import { RequisitionStatus } from './entities/requisition.entity';

// claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2 Backend
// Workflow Implementation"), Part 4 (Phase 2 test requirements):
// "damaged inventory cannot be issued" / "deactivated inventory cannot
// be issued" -- the issue-time half of that guarantee (the other half,
// "damaged/lost return quantities are never credited in the first
// place," is covered by the trigger itself and is NOT testable without
// a real Postgres connection -- see this feature's implementation
// report). This file covers only the new `if (!part.isActive) throw`
// guard added to createRequisition() this round, using the same
// fake-repository precedent as stock-adjustments.service.spec.ts and
// damaged-items.service.spec.ts -- not a database integration test.
function makeService(options: { part: { id: string; unitPrice: string; isActive: boolean } | null }) {
  const savedLines: unknown[] = [];
  const itemsRepo = { findOne: async () => options.part };
  const requisitionsRepo = {
    create: (data: unknown) => data,
    save: async (entity: unknown) => ({ id: 'req-1', ...(entity as object) }),
  };
  const linesRepo = {
    create: (data: unknown) => data,
    save: async (entity: unknown) => {
      savedLines.push(entity);
      return { id: `line-${savedLines.length}`, ...(entity as object) };
    },
  };

  const repoByEntityName: Record<string, unknown> = {
    InventoryItem: itemsRepo,
    Requisition: requisitionsRepo,
    RequisitionLine: linesRepo,
  };

  const manager = { getRepository: (entity: { name: string }) => repoByEntityName[entity.name] };
  const dataSource = {
    transaction: async (fn: (manager: unknown) => Promise<unknown>) => fn(manager),
  } as never;
  const requestExpiryService = { expireStaleRequests: async () => {} } as never;

  const service = new RequisitionsService(dataSource, requestExpiryService);
  return { service, savedLines };
}

test('createRequisition() rejects a line for a deactivated part, before any line is saved', async () => {
  const { service, savedLines } = makeService({ part: { id: 'part-1', unitPrice: '10.00', isActive: false } });
  await assert.rejects(
    () =>
      service.createRequisition(
        { lines: [{ partId: 'part-1', quantity: 1 }] } as never,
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

test('createRequisition() allows a line for an active part, unchanged from before this round', async () => {
  const { service, savedLines } = makeService({ part: { id: 'part-1', unitPrice: '10.00', isActive: true } });
  const result = await service.createRequisition(
    { lines: [{ partId: 'part-1', quantity: 1 }] } as never,
    'user-1',
  );
  assert.equal(savedLines.length, 1);
  assert.equal((result as { requisition: { status: RequisitionStatus } }).requisition.status, RequisitionStatus.PENDING);
});
