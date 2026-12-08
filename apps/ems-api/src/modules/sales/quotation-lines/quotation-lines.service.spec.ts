import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { QuotationLineService } from './quotation-lines.service';

// Implement -- Quotation Permissions & Accepted Immutability, Correction 1
// (v177): update() must resolve the parent quotation's status and reject
// when it is accepted; remove() must NOT gain any such check -- the Delete
// Workflow (quotation and quotation-line DELETE alike) is explicitly out of
// scope for this task. Fakes `DataSource.transaction`/`manager.query`
// directly, routed by a substring of the SQL, matching this repo's existing
// node:test convention.
//
// claude_prompt.txt ("Implement Quotation Status Immutability Fix"):
// extended with create()'s own parent-status lookup (a plain, un-joined
// `SELECT status FROM sales.quotations ... FOR UPDATE`, distinguished from
// update()'s joined `FOR UPDATE OF q` lookup by that substring's absence)
// and with rejected/expired coverage for both create() and update().

function makeService(opts: { parentStatus?: string; lineExists?: boolean; parentExists?: boolean }) {
  const repoUpdateCalls: unknown[] = [];
  const repoDeleteCalls: unknown[] = [];
  const repoSaveCalls: unknown[] = [];
  const fakeLineRepo = {
    create: (entity: unknown) => entity,
    save: async (entity: unknown) => {
      repoSaveCalls.push(entity);
      return entity;
    },
    update: async (criteria: unknown, patch: unknown) => {
      repoUpdateCalls.push({ criteria, patch });
    },
    delete: async (criteria: unknown) => {
      repoDeleteCalls.push(criteria);
    },
    findOne: async () => null,
  };
  const manager = {
    query: async (sql: string) => {
      if (sql.includes('FOR UPDATE OF q')) {
        return opts.lineExists === false ? [] : [{ status: opts.parentStatus }];
      }
      if (sql.includes('SELECT status FROM sales.quotations')) {
        return opts.parentExists === false ? [] : [{ status: opts.parentStatus }];
      }
      return [];
    },
    getRepository: () => fakeLineRepo,
  };
  const dataSource = {
    transaction: async (cb: (m: typeof manager) => Promise<unknown>) => cb(manager),
  } as unknown as ConstructorParameters<typeof QuotationLineService>[1];
  const lineRepository = fakeLineRepo as unknown as ConstructorParameters<typeof QuotationLineService>[0];
  const service = new QuotationLineService(lineRepository, dataSource);
  return { service, repoUpdateCalls, repoDeleteCalls, repoSaveCalls };
}

test('update(): rejects a line edit when the parent quotation is accepted, no write issued', async () => {
  const { service, repoUpdateCalls } = makeService({ parentStatus: 'accepted' });
  await assert.rejects(
    () => service.update('line1', { description: 'tampered' } as never),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_ACCEPTED_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(repoUpdateCalls, []);
});

test('update(): a line on a draft quotation can still be edited (regression)', async () => {
  const { service, repoUpdateCalls } = makeService({ parentStatus: 'draft' });
  await service.update('line1', { description: 'ok' } as never);
  assert.equal(repoUpdateCalls.length, 1);
});

test('update(): a line on a sent quotation can still be edited (regression)', async () => {
  const { service, repoUpdateCalls } = makeService({ parentStatus: 'sent' });
  await service.update('line1', { description: 'ok' } as never);
  assert.equal(repoUpdateCalls.length, 1);
});

test('update(): rejects a line edit when the parent quotation is rejected, no write issued', async () => {
  const { service, repoUpdateCalls } = makeService({ parentStatus: 'rejected' });
  await assert.rejects(
    () => service.update('line1', { description: 'tampered' } as never),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_NOT_DRAFT_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(repoUpdateCalls, []);
});

test('update(): rejects a line edit when the parent quotation is expired, no write issued', async () => {
  const { service, repoUpdateCalls } = makeService({ parentStatus: 'expired' });
  await assert.rejects(
    () => service.update('line1', { description: 'tampered' } as never),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_NOT_DRAFT_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(repoUpdateCalls, []);
});

// claude_prompt.txt ("Implement Quotation Status Immutability Fix"),
// §1.2/§3.2: create() must now look up and lock the target quotation
// (dto.quotationId) before inserting, rejecting accepted/rejected/expired
// parents and a nonexistent parent, while leaving draft/sent untouched.
test('create(): a line on a draft quotation can be created (regression)', async () => {
  const { service, repoSaveCalls } = makeService({ parentStatus: 'draft' });
  await service.create({ quotationId: 'q1', description: 'new line', quantity: 1, unitPrice: 100 } as never);
  assert.equal(repoSaveCalls.length, 1);
});

test('create(): a line on a sent quotation can be created (regression)', async () => {
  const { service, repoSaveCalls } = makeService({ parentStatus: 'sent' });
  await service.create({ quotationId: 'q1', description: 'new line', quantity: 1, unitPrice: 100 } as never);
  assert.equal(repoSaveCalls.length, 1);
});

test('create(): rejects creation when the parent quotation is accepted, no insert issued', async () => {
  const { service, repoSaveCalls } = makeService({ parentStatus: 'accepted' });
  await assert.rejects(
    () => service.create({ quotationId: 'q1', description: 'new line', quantity: 1, unitPrice: 100 } as never),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_ACCEPTED_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(repoSaveCalls, []);
});

test('create(): rejects creation when the parent quotation is rejected, no insert issued', async () => {
  const { service, repoSaveCalls } = makeService({ parentStatus: 'rejected' });
  await assert.rejects(
    () => service.create({ quotationId: 'q1', description: 'new line', quantity: 1, unitPrice: 100 } as never),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_NOT_DRAFT_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(repoSaveCalls, []);
});

test('create(): rejects creation when the parent quotation is expired, no insert issued', async () => {
  const { service, repoSaveCalls } = makeService({ parentStatus: 'expired' });
  await assert.rejects(
    () => service.create({ quotationId: 'q1', description: 'new line', quantity: 1, unitPrice: 100 } as never),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_NOT_DRAFT_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(repoSaveCalls, []);
});

test('create(): a nonexistent parent quotation returns the established not-found response, no insert issued', async () => {
  const { service, repoSaveCalls } = makeService({ parentExists: false });
  await assert.rejects(
    () => service.create({ quotationId: 'nonexistent', description: 'new line', quantity: 1, unitPrice: 100 } as never),
    NotFoundException,
  );
  assert.deepEqual(repoSaveCalls, []);
});

// Correction 1's explicit boundary: remove() gets no new restriction.
// This is not "testable" as an absence of code, so this just confirms
// remove()'s existing, unmodified behavior -- deleting a line on an
// accepted quotation still succeeds, exactly as before this task.
test('remove(): deleting a line on an accepted quotation still succeeds -- unchanged, not restricted by this task', async () => {
  const { service, repoDeleteCalls } = makeService({ parentStatus: 'accepted' });
  await service.remove('line1');
  assert.equal(repoDeleteCalls.length, 1);
});
