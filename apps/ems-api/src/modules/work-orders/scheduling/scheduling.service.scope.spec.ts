import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ScheduledJobService } from './scheduling.service';

function makeService() {
  const calls: unknown[] = [];
  const repository = {
    find: async (options: unknown) => {
      calls.push(options);
      return [{ id: 'schedule-1' }];
    },
  };
  const Service = ScheduledJobService as any;
  return { service: new Service(repository), calls };
}

test('findByIds limits the schedule query to supplied assignment IDs', async () => {
  const { service, calls } = makeService();
  const rows = await service.findByIds(['schedule-1', 'schedule-2']);
  const query = calls[0] as any;
  assert.deepEqual(rows, [{ id: 'schedule-1' }]);
  assert.equal(query.where.id.type, 'in');
  assert.deepEqual(query.where.id.value, ['schedule-1', 'schedule-2']);
  assert.deepEqual(query.order, { createdAt: 'DESC' });
});

test('findByIds returns an empty list without querying for an empty assignment set', async () => {
  const { service, calls } = makeService();
  assert.deepEqual(await service.findByIds([]), []);
  assert.deepEqual(calls, []);
});
