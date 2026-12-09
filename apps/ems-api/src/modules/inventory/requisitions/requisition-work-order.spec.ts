import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { validate } from 'class-validator';
import { CreateRequisitionDto, CreateRequisitionLineDto } from './dto/create-requisition.dto';
import { RequisitionsService } from './requisitions.service';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { Requisition } from './entities/requisition.entity';
import { RequisitionLine } from './entities/requisition-line.entity';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { WorkOrder } from '../../work-orders/entities/work-order.entity';
import { RequisitionsQueryDto } from './dto/requisitions-query.dto';

const UUID = '10000000-0000-0000-0000-000000000001';
const ITEM_ID = '20000000-0000-0000-0000-000000000002';

test('CreateRequisitionDto accepts optional UUID workOrderId and rejects malformed values', async () => {
  const line = () => Object.assign(new CreateRequisitionLineDto(), { partId: ITEM_ID, quantity: 1 });
  const valid = Object.assign(new CreateRequisitionDto(), { workOrderId: UUID, lines: [line()] });
  const absent = Object.assign(new CreateRequisitionDto(), { lines: [line()] });
  const invalid = Object.assign(new CreateRequisitionDto(), { workOrderId: 'not-a-uuid', lines: [line()] });

  assert.deepEqual(await validate(valid), []);
  assert.deepEqual(await validate(absent), []);
  assert.ok((await validate(invalid)).some((error) => error.property === 'workOrderId'));
});

test('RequisitionsQueryDto accepts valid filter and rejects malformed UUID', async () => {
  assert.deepEqual(await validate(Object.assign(new RequisitionsQueryDto(), { workOrderId: UUID })), []);
  assert.ok((await validate(Object.assign(new RequisitionsQueryDto(), { workOrderId: 'invalid' })))
    .some((error) => error.property === 'workOrderId'));
});

function makeService(workOrderExists: boolean) {
  const savedRequisition = { id: '30000000-0000-0000-0000-000000000003' };
  const savedLine = { id: '40000000-0000-0000-0000-000000000004' };
  let workOrderLookups = 0;
  const workOrderRepo = {
    findOne: async () => { workOrderLookups++; return workOrderExists ? { id: UUID } : null; },
  };
  const requisitionRepo = {
    create: (value: unknown) => value,
    save: async (value: unknown) => ({ ...value as object, ...savedRequisition }),
  };
  const lineRepo = {
    create: (value: unknown) => value,
    save: async (value: unknown) => ({ ...value as object, ...savedLine }),
  };
  const itemRepo = {
    findOne: async () => ({ id: ITEM_ID, isActive: true, unitPrice: '10.00' }),
  };
  const manager = {
    getRepository(entity: unknown) {
      if (entity === WorkOrder) return workOrderRepo;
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
  return { service: new RequisitionsService(dataSource as never, expiry), getWorkOrderLookups: () => workOrderLookups };
}

test('createRequisition persists an existing Work Order association', async () => {
  const { service } = makeService(true);
  const result = await service.createRequisition({ workOrderId: UUID, lines: [{ partId: ITEM_ID, quantity: 1 }] } as never, 'user-id');
  assert.equal(result.requisition.workOrderId, UUID);
});

test('createRequisition remains valid without a Work Order', async () => {
  const { service, getWorkOrderLookups } = makeService(false);
  const result = await service.createRequisition({ lines: [{ partId: ITEM_ID, quantity: 1 }] } as never, 'user-id');
  assert.equal(result.requisition.workOrderId, null);
  assert.equal(getWorkOrderLookups(), 0);
});

test('findAll filters by Work Order when supplied and includes assigned and unassigned when omitted', async () => {
  const options: unknown[] = [];
  const repository = { find: async (value: unknown) => { options.push(value); return []; } };
  const dataSource = { getRepository: () => repository, manager: { query: async () => [] } };
  const expiry = { expireStaleRequests: async () => undefined } as RequestExpiryService;
  const service = new RequisitionsService(dataSource as never, expiry);

  await service.findAll(UUID);
  await service.findAll();
  assert.deepEqual(options[0], { where: { workOrderId: UUID }, order: { createdAt: 'DESC' } });
  assert.deepEqual(options[1], { where: {}, order: { createdAt: 'DESC' } });
});

test('findByWorkOrderIds batches all project Work Order ids in one query', async () => {
  let where: Record<string, unknown> | undefined;
  const repository = { find: async (options: { where: Record<string, unknown> }) => { where = options.where; return []; } };
  const dataSource = { getRepository: () => repository, manager: { query: async () => [] } };
  const expiry = { expireStaleRequests: async () => undefined } as RequestExpiryService;
  const service = new RequisitionsService(dataSource as never, expiry);

  await service.findByWorkOrderIds([UUID, '20000000-0000-0000-0000-000000000002']);
  const workOrderIds = where?.workOrderId as { value?: string[] };
  assert.deepEqual(workOrderIds.value, [UUID, '20000000-0000-0000-0000-000000000002']);
  assert.deepEqual(await service.findByWorkOrderIds([]), []);
});

// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: Return Workflow
// Implementation"), Section 5: findOne() now also enriches each line with
// returnEligibility/issueLotAllocations (computed via
// return-eligibility.util.ts's own raw manager.query() calls), so this
// mock's manager.query must return a plausible stub row for each query
// those helpers issue instead of an unconditional empty array -- a real
// empty array would make the util's own `const [{ x }] = await ...`
// destructuring throw, not just return an empty result.
test('findOne returns workOrderId together with the existing Requisition Lines, enriched with return eligibility', async () => {
  const requisition = { id: 'req-id', requestedBy: null, workOrderId: UUID };
  const line = { id: 'line-id', requisitionId: 'req-id' };
  const dataSource = {
    getRepository(entity: unknown) {
      if (entity === Requisition) return { findOne: async () => requisition };
      if (entity === RequisitionLine) return { find: async () => [line] };
      throw new Error('Unexpected repository');
    },
    manager: {
      query: async (sql: string) => {
        if (sql.includes('FROM inventory.requisition_lines WHERE id')) return [{ part_id: 'part-id' }];
        if (sql.includes('FROM inventory.items WHERE id')) return [{ return_policy: 'partial' }];
        if (sql.includes('AS issued')) return [{ issued: '0' }];
        if (sql.includes('AS approved')) return [{ approved: '0' }];
        if (sql.includes('AS pending')) return [{ pending: '0' }];
        return []; // getIssueLotAllocations: no allocation rows for this unit's stub part
      },
    },
  };
  const expiry = { expireStaleRequests: async () => undefined } as RequestExpiryService;
  const service = new RequisitionsService(dataSource as never, expiry);

  const result = await service.findOne('req-id');
  assert.equal(result.workOrderId, UUID);
  assert.equal(result.lines.length, 1);
  assert.equal(result.lines[0].id, 'line-id');
  assert.equal(result.lines[0].requisitionId, 'req-id');
  assert.equal(result.lines[0].returnEligibility.returnPolicy, 'partial');
  assert.deepEqual(result.lines[0].issueLotAllocations, []);
});

test('createRequisition rejects a nonexistent Work Order', async () => {
  const { service } = makeService(false);
  await assert.rejects(
    () => service.createRequisition({ workOrderId: UUID, lines: [{ partId: ITEM_ID, quantity: 1 }] } as never, 'user-id'),
    /Work Order .* not found/i,
  );
});

