import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { QuotationLineService } from './quotation-lines.service';

// Implement -- Quotation Permissions & Accepted Immutability, Correction 1
// (v177): update() must resolve the parent quotation's status and reject
// when it is accepted; remove() must NOT gain any such check -- the Delete
// Workflow (quotation and quotation-line DELETE alike) is explicitly out of
// scope for this task. Fakes `DataSource.transaction`/`manager.query`
// directly, routed by a substring of the SQL, matching this repo's existing
// node:test convention.

function makeService(opts: { parentStatus?: string; lineExists?: boolean }) {
  const repoUpdateCalls: unknown[] = [];
  const repoDeleteCalls: unknown[] = [];
  const fakeLineRepo = {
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
      return [];
    },
    getRepository: () => fakeLineRepo,
  };
  const dataSource = {
    transaction: async (cb: (m: typeof manager) => Promise<void>) => cb(manager),
  } as unknown as ConstructorParameters<typeof QuotationLineService>[1];
  const lineRepository = fakeLineRepo as unknown as ConstructorParameters<typeof QuotationLineService>[0];
  const service = new QuotationLineService(lineRepository, dataSource);
  return { service, repoUpdateCalls, repoDeleteCalls };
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

// Correction 1's explicit boundary: remove() gets no new restriction.
// This is not "testable" as an absence of code, so this just confirms
// remove()'s existing, unmodified behavior -- deleting a line on an
// accepted quotation still succeeds, exactly as before this task.
test('remove(): deleting a line on an accepted quotation still succeeds -- unchanged, not restricted by this task', async () => {
  const { service, repoDeleteCalls } = makeService({ parentStatus: 'accepted' });
  await service.remove('line1');
  assert.equal(repoDeleteCalls.length, 1);
});
