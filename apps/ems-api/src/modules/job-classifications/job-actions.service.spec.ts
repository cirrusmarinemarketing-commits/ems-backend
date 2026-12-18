import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { JobActionsService } from './job-actions.service';
import { JobActionMaster } from './entities/job-action.entity';

// Mirrors job-systems.service.spec.ts exactly -- same reasoning, applied
// to operations.job_actions.

function makeRow(overrides: Partial<JobActionMaster> = {}): JobActionMaster {
  return { id: randomUUID(), code: 1, name: 'Service', isActive: true, createdAt: new Date(), updatedAt: new Date(), ...overrides };
}

function makeService(initialRows: JobActionMaster[] = []) {
  const rows = new Map(initialRows.map((r) => [r.id, r]));
  let failNextSaveWith: unknown;
  const repository = {
    find: async ({ where, order }: { where?: Partial<JobActionMaster>; order?: Record<string, 'ASC' | 'DESC'> } = {}) => {
      let result = [...rows.values()];
      if (where && 'isActive' in where) result = result.filter((r) => r.isActive === where.isActive);
      if (where && 'code' in where) result = result.filter((r) => r.code === where.code);
      if (order?.code) result = result.sort((a, b) => (order.code === 'DESC' ? b.code - a.code : a.code - b.code));
      return result;
    },
    findOne: async ({ where }: { where: { id?: string; code?: number } }) => {
      if (where.id !== undefined) return rows.get(where.id) ?? null;
      if (where.code !== undefined) return [...rows.values()].find((r) => r.code === where.code) ?? null;
      return null;
    },
    create: (partial: Partial<JobActionMaster>) => ({ id: randomUUID(), isActive: true, createdAt: new Date(), updatedAt: new Date(), ...partial }) as JobActionMaster,
    save: async (entity: JobActionMaster) => {
      if (failNextSaveWith) {
        const err = failNextSaveWith;
        failNextSaveWith = undefined;
        throw err;
      }
      rows.set(entity.id, entity);
      return entity;
    },
  } as unknown as import('typeorm').Repository<JobActionMaster>;
  return {
    service: new JobActionsService(repository),
    rows,
    failNextSaveWithUniqueViolation: () => {
      const err = Object.assign(new QueryFailedError('INSERT', [], new Error('duplicate key value violates unique constraint "idx_job_actions_code"')), { code: '23505' });
      failNextSaveWith = err;
    },
  };
}

test('findAll(): returns rows ordered by code ascending, by default unfiltered', async () => {
  const { service } = makeService([makeRow({ code: 3 }), makeRow({ code: 1 }), makeRow({ code: 2 })]);
  const result = await service.findAll();
  assert.deepEqual(result.map((r) => r.code), [1, 2, 3]);
});

test('findAll({isActive: "true"}): filters to only active rows', async () => {
  const active = makeRow({ code: 1, isActive: true });
  const inactive = makeRow({ code: 2, isActive: false });
  const { service } = makeService([active, inactive]);
  const result = await service.findAll({ isActive: 'true' });
  assert.deepEqual(result.map((r) => r.id), [active.id]);
});

test('findOne(): a missing id throws NotFoundException', async () => {
  const { service } = makeService();
  await assert.rejects(() => service.findOne('does-not-exist'), NotFoundException);
});

test('create(): a duplicate code/name unique violation surfaces as a clean 409, not a raw 500', async () => {
  const { service, failNextSaveWithUniqueViolation } = makeService([makeRow({ code: 1, name: 'Service' })]);
  failNextSaveWithUniqueViolation();
  await assert.rejects(() => service.create({ code: 1, name: 'Service' }), ConflictException);
});

test('setActive(false) then setActive(true): round-trips cleanly, never touching code/name', async () => {
  const row = makeRow({ code: 4, name: 'Rebuild', isActive: true });
  const { service } = makeService([row]);
  const deactivated = await service.setActive(row.id, false);
  assert.equal(deactivated.isActive, false);
  assert.equal(deactivated.code, 4);
  const reactivated = await service.setActive(row.id, true);
  assert.equal(reactivated.isActive, true);
});

test('assertActiveForWorkOrder(): an inactive row is rejected with a 400, distinct from "missing" (404)', async () => {
  const row = makeRow({ isActive: false });
  const { service } = makeService([row]);
  await assert.rejects(() => service.assertActiveForWorkOrder(row.id), BadRequestException);
});

test('findByCode(): resolves the row with that exact code, or null if none exists', async () => {
  const row = makeRow({ code: 5, name: 'Additional Work' });
  const { service } = makeService([row]);
  assert.equal((await service.findByCode(5))!.id, row.id);
  assert.equal(await service.findByCode(99), null);
});
