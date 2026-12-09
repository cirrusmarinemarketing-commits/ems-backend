import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ReturnsService } from './returns.service';
import { Return } from './entities/return.entity';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { ReturnsQueryDto } from './dto/returns-query.dto';
import { validate } from 'class-validator';

const WORK_ORDER_ID = '10000000-0000-0000-0000-000000000001';

test('ReturnsQueryDto validates optional Work Order UUID filter', async () => {
  assert.deepEqual(await validate(Object.assign(new ReturnsQueryDto(), { workOrderId: WORK_ORDER_ID })), []);
  assert.ok((await validate(Object.assign(new ReturnsQueryDto(), { workOrderId: 'invalid' })))
    .some((error) => error.property === 'workOrderId'));
});

test('findAll(workOrderId) uses duplicate-safe correlated EXISTS through source requisition lines', async () => {
  let predicate = '';
  let parameters: Record<string, string> | undefined;
  const qb = {
    where() { return this; },
    andWhere(sql: string, values: Record<string, string>) { predicate = sql; parameters = values; return this; },
    orderBy() { return this; },
    getMany: async () => [],
  };
  const repository = { createQueryBuilder: () => qb };
  const dataSource = { getRepository: (entity: unknown) => entity === Return ? repository : null, manager: { query: async () => [] } };
  const expiry = { expireStaleRequests: async () => undefined } as RequestExpiryService;
  const service = new ReturnsService(dataSource as never, expiry, {} as never);

  await service.findAll(WORK_ORDER_ID);
  assert.match(predicate, /EXISTS\s*\(/i);
  assert.match(predicate, /return_lines/i);
  assert.match(predicate, /requisition_lines/i);
  assert.match(predicate, /requisitions/i);
  assert.deepEqual(parameters, { workOrderId: WORK_ORDER_ID });
});

test('findAll() without workOrderId retains the unfiltered list query', async () => {
  let filtered = false;
  const qb = {
    where() { return this; },
    andWhere() { filtered = true; return this; },
    orderBy() { return this; },
    getMany: async () => [],
  };
  const repository = { createQueryBuilder: () => qb };
  const dataSource = { getRepository: () => repository, manager: { query: async () => [] } };
  const expiry = { expireStaleRequests: async () => undefined } as RequestExpiryService;
  const service = new ReturnsService(dataSource as never, expiry, {} as never);

  await service.findAll();
  assert.equal(filtered, false);
});

test('a Return with lines matching one Work Order is returned once and can match each source Work Order separately', async () => {
  const header = { id: 'return-1', returnedBy: null };
  const seenFilters: string[] = [];
  const qb = {
    where() { return this; },
    andWhere(_sql: string, values: { workOrderId: string }) { seenFilters.push(values.workOrderId); return this; },
    orderBy() { return this; },
    getMany: async () => [header],
  };
  const repository = { createQueryBuilder: () => qb };
  const dataSource = { getRepository: () => repository, manager: { query: async () => [] } };
  const expiry = { expireStaleRequests: async () => undefined } as RequestExpiryService;
  const service = new ReturnsService(dataSource as never, expiry, {} as never);
  const otherWorkOrderId = '20000000-0000-0000-0000-000000000002';

  const first = await service.findAll(WORK_ORDER_ID);
  const second = await service.findAll(otherWorkOrderId);
  assert.deepEqual(first.map((row) => row.id), ['return-1']);
  assert.deepEqual(second.map((row) => row.id), ['return-1']);
  assert.deepEqual(seenFilters, [WORK_ORDER_ID, otherWorkOrderId]);
});
