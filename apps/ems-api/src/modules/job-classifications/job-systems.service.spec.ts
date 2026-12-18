import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { JobSystemsService } from './job-systems.service';
import { JobSystemMaster } from './entities/job-system.entity';

// claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
// Order Integration"), Section 7: "Job Systems CRUD," "Duplicate code and
// name validation," "Active / inactive behavior." Same "plain fakes, no
// mocking library" convention as suppliers.service.spec.ts/units'.
// Duplicate-code/name REJECTION is a real Postgres UNIQUE index (Phase 1's
// own migration), not application logic -- not re-provable without a live
// database (same documented limitation as every other *.service.spec.ts
// in this codebase that splits DB-enforced behavior out into a separate
// *.integration.spec.ts). What IS application logic, and genuinely
// tested here, is that a QueryFailedError carrying Postgres's real unique-
// violation code (23505) is converted to a clean 409 by rethrowDbError,
// not left as an unhandled 500 -- the actual code path this service's
// create()/update() run through.

function makeRow(overrides: Partial<JobSystemMaster> = {}): JobSystemMaster {
  return { id: randomUUID(), code: 0, name: 'Others', isActive: true, createdAt: new Date(), updatedAt: new Date(), ...overrides };
}

function makeService(initialRows: JobSystemMaster[] = []) {
  const rows = new Map(initialRows.map((r) => [r.id, r]));
  let failNextSaveWith: unknown;
  const repository = {
    find: async ({ where, order }: { where?: Partial<JobSystemMaster>; order?: Record<string, 'ASC' | 'DESC'> } = {}) => {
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
    create: (partial: Partial<JobSystemMaster>) => ({ id: randomUUID(), isActive: true, createdAt: new Date(), updatedAt: new Date(), ...partial }) as JobSystemMaster,
    save: async (entity: JobSystemMaster) => {
      if (failNextSaveWith) {
        const err = failNextSaveWith;
        failNextSaveWith = undefined;
        throw err;
      }
      rows.set(entity.id, entity);
      return entity;
    },
  } as unknown as import('typeorm').Repository<JobSystemMaster>;
  return {
    service: new JobSystemsService(repository),
    rows,
    failNextSaveWithUniqueViolation: () => {
      const err = Object.assign(new QueryFailedError('INSERT', [], new Error('duplicate key value violates unique constraint "idx_job_systems_code"')), { code: '23505' });
      failNextSaveWith = err;
    },
  };
}

test('findAll(): returns rows ordered by code ascending, by default unfiltered', async () => {
  const { service } = makeService([makeRow({ code: 2 }), makeRow({ code: 0 }), makeRow({ code: 1 })]);
  const result = await service.findAll();
  assert.deepEqual(result.map((r) => r.code), [0, 1, 2]);
});

test('findAll({isActive: "true"}): filters to only active rows', async () => {
  const active = makeRow({ code: 0, isActive: true });
  const inactive = makeRow({ code: 1, isActive: false });
  const { service } = makeService([active, inactive]);
  const result = await service.findAll({ isActive: 'true' });
  assert.deepEqual(result.map((r) => r.id), [active.id]);
});

test('findAll({isActive: "false"}): filters to only inactive rows -- inactive Master records remain listable, per Section 6', async () => {
  const active = makeRow({ code: 0, isActive: true });
  const inactive = makeRow({ code: 1, isActive: false });
  const { service } = makeService([active, inactive]);
  const result = await service.findAll({ isActive: 'false' });
  assert.deepEqual(result.map((r) => r.id), [inactive.id]);
});

test('findOne(): a missing id throws NotFoundException', async () => {
  const { service } = makeService();
  await assert.rejects(() => service.findOne('does-not-exist'), NotFoundException);
});

test('create(): a duplicate code/name unique violation surfaces as a clean 409, not a raw 500', async () => {
  const { service, failNextSaveWithUniqueViolation } = makeService([makeRow({ code: 0, name: 'Others' })]);
  failNextSaveWithUniqueViolation();
  await assert.rejects(() => service.create({ code: 0, name: 'Others' }), ConflictException);
});

test('create(): a new row is created active by default', async () => {
  const { service } = makeService();
  const created = await service.create({ code: 5, name: 'Cooling' });
  assert.equal(created.isActive, true);
});

test('setActive(false) then setActive(true): round-trips cleanly, never touching code/name', async () => {
  const row = makeRow({ code: 3, name: 'Water Maker', isActive: true });
  const { service } = makeService([row]);
  const deactivated = await service.setActive(row.id, false);
  assert.equal(deactivated.isActive, false);
  assert.equal(deactivated.code, 3);
  const reactivated = await service.setActive(row.id, true);
  assert.equal(reactivated.isActive, true);
});

test('setActive(): a missing id 404s', async () => {
  const { service } = makeService();
  await assert.rejects(() => service.setActive('does-not-exist', false), NotFoundException);
});

test('assertActiveForWorkOrder(): an active row resolves and returns the row', async () => {
  const row = makeRow({ isActive: true });
  const { service } = makeService([row]);
  const resolved = await service.assertActiveForWorkOrder(row.id);
  assert.equal(resolved.id, row.id);
});

test('assertActiveForWorkOrder(): an inactive row is rejected with a 400, distinct from "missing" (404)', async () => {
  const row = makeRow({ isActive: false });
  const { service } = makeService([row]);
  await assert.rejects(() => service.assertActiveForWorkOrder(row.id), BadRequestException);
});

test('findByCode(): resolves the row with that exact code, or null if none exists', async () => {
  const row = makeRow({ code: 7, name: 'Engine Room/Pumps/Auxiliary' });
  const { service } = makeService([row]);
  assert.equal((await service.findByCode(7))!.id, row.id);
  assert.equal(await service.findByCode(99), null);
});
