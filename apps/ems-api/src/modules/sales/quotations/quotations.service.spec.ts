import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { QuotationService } from './quotations.service';

// Implement -- Quotation Permissions & Accepted Immutability: focused tests
// for the new authorization/immutability logic added to this service this
// round -- not a full re-test of create()/replace()'s existing business
// logic, which is unchanged except where noted. Fakes `DataSource` /
// `QueryRunner` directly, routed by a substring of the SQL, matching this
// repo's existing node:test convention (plain fakes, no mocking library).

type QueryLog = { sql: string; params: unknown[] }[];

function makeFakeQueryRunner(opts: { currentStatus?: string }) {
  const queries: QueryLog = [];
  return {
    connect: async () => {},
    startTransaction: async () => {},
    commitTransaction: async () => {},
    rollbackTransaction: async () => {},
    release: async () => {},
    query: async (sql: string, params: unknown[] = []) => {
      queries.push({ sql, params });
      if (sql.includes('SELECT status FROM sales.quotations')) {
        return opts.currentStatus === undefined ? [] : [{ status: opts.currentStatus }];
      }
      if (sql.includes('UPDATE sales.quotations')) {
        return [
          [{ id: params[0], number: 'QTM2611001', status: params[1], sent_at: null, accepted_at: null }],
          1,
        ];
      }
      return [];
    },
    queries,
  };
}

function makeAssertPermissionSpy(opts: { throwsFor?: string } = {}) {
  const calls: { userId: string; code: string }[] = [];
  const assertPermission = async (userId: string, code: string) => {
    calls.push({ userId, code });
    if (opts.throwsFor && code === opts.throwsFor) {
      throw new ForbiddenException(`Missing permission: ${code}`, { errorCode: 'PERMISSION_DENIED' });
    }
  };
  return { assertPermission, calls };
}

function makeUpdateStatusService(opts: { currentStatus?: string; throwsFor?: string }) {
  const queryRunner = makeFakeQueryRunner({ currentStatus: opts.currentStatus });
  const dataSource = { createQueryRunner: () => queryRunner } as unknown as ConstructorParameters<typeof QuotationService>[1];
  const spy = makeAssertPermissionSpy({ throwsFor: opts.throwsFor });
  const permissionsService = { assertPermission: spy.assertPermission } as unknown as ConstructorParameters<typeof QuotationService>[2];
  const service = new QuotationService({} as ConstructorParameters<typeof QuotationService>[0], dataSource, permissionsService);
  return { service, queryRunner, spy };
}

test('updateStatus: accepted is terminal -- rejected before the target is even consulted, assertPermission never called', async () => {
  const { service, spy } = makeUpdateStatusService({ currentStatus: 'accepted' });
  await assert.rejects(
    () => service.updateStatus('q1', 'draft', 'u1'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_ACCEPTED_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(spy.calls, []);
});

test('updateStatus: transitioning to accepted requires sales.approve, not sales.update', async () => {
  const { service, spy } = makeUpdateStatusService({ currentStatus: 'draft' });
  const result = await service.updateStatus('q1', 'accepted', 'u1');
  assert.equal(result?.status, 'accepted');
  assert.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.approve' }]);
});

test('updateStatus: a user with sales.update but not sales.approve cannot approve', async () => {
  const { service } = makeUpdateStatusService({ currentStatus: 'draft', throwsFor: 'sales.approve' });
  await assert.rejects(() => service.updateStatus('q1', 'accepted', 'u1'), ForbiddenException);
});

test('updateStatus: a user with sales.approve but not sales.update can still approve', async () => {
  // throwsFor sales.update only -- the approve path never asks for it, so
  // this must still succeed.
  const { service } = makeUpdateStatusService({ currentStatus: 'draft', throwsFor: 'sales.update' });
  const result = await service.updateStatus('q1', 'accepted', 'u1');
  assert.equal(result?.status, 'accepted');
});

test('updateStatus: every other permitted transition still requires sales.update', async () => {
  const { service, spy } = makeUpdateStatusService({ currentStatus: 'draft' });
  const result = await service.updateStatus('q1', 'sent', 'u1');
  assert.equal(result?.status, 'sent');
  assert.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.update' }]);
});

test('updateStatus: missing sales.update rejects an ordinary (non-approval) transition', async () => {
  const { service } = makeUpdateStatusService({ currentStatus: 'draft', throwsFor: 'sales.update' });
  await assert.rejects(() => service.updateStatus('q1', 'sent', 'u1'), ForbiddenException);
});

test('updateStatus: invalid target status is still rejected before any permission check (unchanged existing behavior)', async () => {
  const { service, spy } = makeUpdateStatusService({ currentStatus: 'draft' });
  await assert.rejects(() => service.updateStatus('q1', 'not-a-status', 'u1'));
  assert.deepEqual(spy.calls, []);
});

// claude_prompt.txt ("Implement Quotation Status Immutability Fix"):
// rejected/expired are now terminal too, same as accepted above -- no
// status-update query runner has already run, and assertPermission is
// never reached, for any transition away from either status.
test('updateStatus: rejected is terminal -- rejected before the target is even consulted, assertPermission never called, no UPDATE issued', async () => {
  const { service, spy, queryRunner } = makeUpdateStatusService({ currentStatus: 'rejected' });
  await assert.rejects(
    () => service.updateStatus('q1', 'draft', 'u1'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_NOT_DRAFT_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(spy.calls, []);
  assert.ok(!queryRunner.queries.some((q) => q.sql.includes('UPDATE sales.quotations')));
});

test('updateStatus: rejected cannot transition to sent either, even with sales.update held', async () => {
  const { service, spy } = makeUpdateStatusService({ currentStatus: 'rejected' });
  await assert.rejects(
    () => service.updateStatus('q1', 'sent', 'u1'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_NOT_DRAFT_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(spy.calls, []);
});

test('updateStatus: expired is terminal -- cannot transition to draft, assertPermission never called, no UPDATE issued', async () => {
  const { service, spy, queryRunner } = makeUpdateStatusService({ currentStatus: 'expired' });
  await assert.rejects(
    () => service.updateStatus('q1', 'draft', 'u1'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_NOT_DRAFT_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(spy.calls, []);
  assert.ok(!queryRunner.queries.some((q) => q.sql.includes('UPDATE sales.quotations')));
});

test('updateStatus: expired cannot transition directly to accepted either, even with sales.approve held', async () => {
  const { service, spy } = makeUpdateStatusService({ currentStatus: 'expired' });
  await assert.rejects(
    () => service.updateStatus('q1', 'accepted', 'u1'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_NOT_DRAFT_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(spy.calls, []);
});

// update() (header PATCH) -- immutability check, added v185; re-worked for
// v186's Draft-vs-Revision authorization split (claude_prompt.txt, "v186
// -- Quotation Authorization & Editing Workflow Refactor").
function makeUpdateService(opts: {
  currentStatus?: string;
  throwsFor?: string;
}) {
  const repoUpdateCalls: { criteria: unknown; patch: unknown }[] = [];
  const fakeLineRepo = {
    update: async (criteria: unknown, patch: unknown) => {
      repoUpdateCalls.push({ criteria, patch });
    },
  };
  const manager = {
    query: async (sql: string) => {
      if (sql.includes('SELECT status FROM sales.quotations')) {
        return opts.currentStatus === undefined ? [] : [{ status: opts.currentStatus }];
      }
      return [];
    },
    getRepository: () => fakeLineRepo,
  };
  const dataSource = {
    transaction: async (cb: (m: typeof manager) => Promise<void>) => cb(manager),
  } as unknown as ConstructorParameters<typeof QuotationService>[1];
  const spy = makeAssertPermissionSpy({ throwsFor: opts.throwsFor });
  const permissionsService = { assertPermission: spy.assertPermission } as unknown as ConstructorParameters<typeof QuotationService>[2];
  const quotationRepository = {
    findOne: async () => ({ id: 'q1', status: opts.currentStatus }),
  } as unknown as ConstructorParameters<typeof QuotationService>[0];
  const service = new QuotationService(quotationRepository, dataSource, permissionsService);
  return { service, repoUpdateCalls, spy };
}

test('update(): rejects a header edit on an accepted quotation, no write issued, no permission check', async () => {
  const { service, repoUpdateCalls, spy } = makeUpdateService({ currentStatus: 'accepted' });
  await assert.rejects(
    () => service.update('q1', { notes: 'tampered' } as never, 'u1'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_ACCEPTED_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(repoUpdateCalls, []);
  assert.deepEqual(spy.calls, []);
});

// v186: every non-Draft status is immutable through this route, not just
// 'accepted' -- 'sent'/'rejected'/'expired' get the new, distinct error
// code (editing them now requires a Revision instead).
test('update(): rejects a header edit on a non-draft, non-accepted quotation (sent), no write issued', async () => {
  const { service, repoUpdateCalls, spy } = makeUpdateService({ currentStatus: 'sent' });
  await assert.rejects(
    () => service.update('q1', { notes: 'tampered' } as never, 'u1'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_NOT_DRAFT_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(repoUpdateCalls, []);
  assert.deepEqual(spy.calls, []);
});

test('update(): a draft quotation can still be edited (regression), authorized via sales.read access-scope only', async () => {
  const { service, repoUpdateCalls, spy } = makeUpdateService({ currentStatus: 'draft' });
  await service.update('q1', { notes: 'ok' } as never, 'u1');
  assert.equal(repoUpdateCalls.length, 1);
  assert.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.read' }]);
});

test('update() (PATCH): header edits succeed when a quotation has neither Parts nor priced CTL costs', async () => {
  const { service, repoUpdateCalls } = makeUpdateService({ currentStatus: 'draft' });
  await service.update('q1', { notes: 'ok' } as never, 'u1');
  assert.equal(repoUpdateCalls.length, 1);
});

// v186, "User with sales.read but without sales.update can edit an
// accessible Draft" / "User without sales.revise can edit an accessible
// Draft": Draft editing never asks for either sales.update or
// sales.revise -- only sales.read's access-scope check (asserted above,
// via the spy) is ever called, so a caller missing those two permissions
// is never even checked against them and is not blocked.
test('update(): draft editing requires only sales.read -- never asks for sales.update or sales.revise', async () => {
  const { service, spy } = makeUpdateService({ currentStatus: 'draft', throwsFor: 'sales.update' });
  await service.update('q1', { notes: 'ok' } as never, 'u1');
  assert.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.read' }]);
});

// v186, "User without access to the quotation cannot edit it": a user who
// fails the sales.read access-scope check cannot edit a Draft either.
test('update(): a user without quotation access (sales.read) cannot edit a draft', async () => {
  const { service, repoUpdateCalls } = makeUpdateService({ currentStatus: 'draft', throwsFor: 'sales.read' });
  await assert.rejects(() => service.update('q1', { notes: 'ok' } as never, 'u1'), ForbiddenException);
  assert.deepEqual(repoUpdateCalls, []);
});

// replace() (PUT, full edit-in-place save) -- same v186 authorization
// split as update() above, exercised against replace()'s own
// queryRunner-based transaction shape.
function makeReplaceService(opts: {
  currentStatus?: string;
  throwsFor?: string;
  existingGroups?: { id: string; supplier_id: string | null; source_name: string }[];
  unknownSupplierIds?: string[];
}) {
  const queries: QueryLog = [];
  const queryRunner = {
    connect: async () => {},
    startTransaction: async () => {},
    commitTransaction: async () => {},
    rollbackTransaction: async () => {},
    release: async () => {},
    query: async (sql: string, params: unknown[] = []) => {
      queries.push({ sql, params });
      if (sql.includes('SELECT id, number, status FROM sales.quotations')) {
        return opts.currentStatus === undefined ? [] : [{ id: params[0], number: 'QTM2611001', status: opts.currentStatus }];
      }
      if (sql.includes('FROM core.companies')) {
        return [{ id: params[0], is_active: true }];
      }
      // claude_prompt.txt ("CHANGE 1"): same two branches makeCreateService()
      // above needs, for the same reason -- resolveGroupSupplier()'s
      // existence check, and replace()'s own pre-delete existing-groups
      // snapshot.
      if (sql.includes('SELECT name FROM procurement.suppliers WHERE id')) {
        return opts.unknownSupplierIds?.includes(params[0] as string)
          ? []
          : [{ name: `Supplier ${params[0]}` }];
      }
      if (sql.includes('SELECT id, supplier_id, source_name FROM sales.quotation_external_groups WHERE quotation_id')) {
        return opts.existingGroups ?? [];
      }
      if (sql.includes('INSERT INTO sales.quotation_external_groups')) {
        return [{ id: 'new-group-id' }];
      }
      if (sql.includes('INSERT INTO sales.quotation_external_parts')) {
        return [{ id: 'new-part-id' }];
      }
      return [];
    },
  };
  const dataSource = { createQueryRunner: () => queryRunner } as unknown as ConstructorParameters<typeof QuotationService>[1];
  const spy = makeAssertPermissionSpy({ throwsFor: opts.throwsFor });
  const permissionsService = { assertPermission: spy.assertPermission } as unknown as ConstructorParameters<typeof QuotationService>[2];
  const service = new QuotationService({} as ConstructorParameters<typeof QuotationService>[0], dataSource, permissionsService);
  return { service, queryRunner, spy, queries };
}

const MINIMAL_REPLACE_DTO = {
  customerName: 'Acme',
  quotationDate: '2026-11-14',
  clientId: '11111111-1111-1111-1111-111111111111',
  companyId: '22222222-2222-2222-2222-222222222222',
  items: [{ qty: 1 }],
} as never;

test('replace(): rejects a full edit-in-place save on an accepted quotation', async () => {
  const { service, spy } = makeReplaceService({ currentStatus: 'accepted' });
  await assert.rejects(
    () => service.replace('q1', MINIMAL_REPLACE_DTO, 'u1'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_ACCEPTED_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(spy.calls, []);
});

test('replace(): rejects a full edit-in-place save on a non-draft, non-accepted quotation (expired)', async () => {
  const { service, spy } = makeReplaceService({ currentStatus: 'expired' });
  await assert.rejects(
    () => service.replace('q1', MINIMAL_REPLACE_DTO, 'u1'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      assert.equal(((err as ForbiddenException).getResponse() as { errorCode: string }).errorCode, 'QUOTATION_NOT_DRAFT_IMMUTABLE');
      return true;
    },
  );
  assert.deepEqual(spy.calls, []);
});

test('replace(): a draft quotation can still be fully edited, authorized via sales.read access-scope only', async () => {
  const { service, spy } = makeReplaceService({ currentStatus: 'draft' });
  const result = await service.replace('q1', MINIMAL_REPLACE_DTO, 'u1');
  assert.equal(result.status, 'draft');
  assert.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.read' }]);
});

test('replace(): accepts priced CTL Labour when there are no Parts', async () => {
  const { service } = makeReplaceService({ currentStatus: 'draft' });
  const result = await service.replace('q1', {
    customerName: 'Acme',
    quotationDate: '2026-11-14',
    companyId: '22222222-2222-2222-2222-222222222222',
    items: [],
    ctlState: { labour: { included: true, price: 10 } },
  } as never, 'u1');
  assert.equal(result.status, 'draft');
});

test('replace(): rejects neither Parts nor priced CTL Labour before writing the quotation', async () => {
  const { service, queries } = makeReplaceService({ currentStatus: 'draft' });
  await assert.rejects(
    () => service.replace('q1', {
      customerName: 'Acme',
      quotationDate: '2026-11-14',
      clientId: '11111111-1111-1111-1111-111111111111',
      companyId: '22222222-2222-2222-2222-222222222222',
      items: [],
      externalGroups: [{ sourceName: 'Supplier', installationIncluded: true, parts: [] }],
      ctlState: {},
      ctlItems: [],
    } as never, 'u1'),
    BadRequestException,
  );
  assert.equal(queries.some((query) => query.sql.includes('UPDATE sales.quotations SET')), false);
});

test('replace(): persists a standalone customer name when no client is linked', async () => {
  const { service, queries } = makeReplaceService({ currentStatus: 'draft' });
  await service.replace('q1', {
    customerName: '  Walk-in Customer  ',
    quotationDate: '2026-11-14',
    companyId: '22222222-2222-2222-2222-222222222222',
    clientId: undefined,
    items: [{ qty: 1 }],
  } as never, 'u1');
  const updateCall = queries.find((q) => q.sql.includes('UPDATE sales.quotations SET'));
  assert.ok(updateCall?.sql.includes('customer_name = $4'));
  assert.equal(updateCall?.params[2], null);
  assert.equal(updateCall?.params[3], 'Walk-in Customer');
});

test('replace(): draft editing never asks for sales.update or sales.revise', async () => {
  const { service, spy } = makeReplaceService({ currentStatus: 'draft', throwsFor: 'sales.update' });
  await service.replace('q1', MINIMAL_REPLACE_DTO, 'u1');
  assert.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.read' }]);
});

test('replace(): a user without quotation access (sales.read) cannot edit a draft', async () => {
  const { service } = makeReplaceService({ currentStatus: 'draft', throwsFor: 'sales.read' });
  await assert.rejects(() => service.replace('q1', MINIMAL_REPLACE_DTO, 'u1'), ForbiddenException);
});

// createRevision() -- v186's new Revision-creation endpoint. Fakes a
// DataSource whose createQueryRunner() returns one shared fake queryRunner
// routed by SQL substring, same convention as the rest of this file.
function makeRevisionService(opts: {
  sourceStatus?: string;
  throwsFor?: string;
  groups?: Record<string, unknown>[];
  parts?: Record<string, unknown>[];
  lines?: Record<string, unknown>[];
  ctlItems?: unknown[];
}) {
  const inserted: { sql: string; params: unknown[] }[] = [];
  const groupInserts: { sql: string; params: unknown[] }[] = [];
  const source = opts.sourceStatus === undefined
    ? undefined
    : {
      id: 'src-1',
      status: opts.sourceStatus,
      customer_name: 'Source Customer',
      effective_customer_name: 'Source Customer',
      company_id: 'company-1',
      client_id: 'client-1',
      subtotal: '100.00',
      discount_type: 'percent',
      discount_value: '0.00',
      tax_rate: '7.00',
      currency: 'THB',
      notes: 'source notes',
      terms: 'source terms',
      project_id: 'project-1',
      vessel_id: 'vessel-1',
      description: 'source description',
      location: 'Phuket',
      parts_subtotal: '100.00',
      shipping_total: '0.00',
      import_tax_total: '0.00',
      ctl_total: '0.00',
      discount_amount: '0.00',
      total: '100.00',
      ctl_items: opts.ctlItems ?? [],
    };

  const queryRunner = {
    connect: async () => {},
    startTransaction: async () => {},
    commitTransaction: async () => {},
    rollbackTransaction: async () => {},
    release: async () => {},
    query: async (sql: string, params: unknown[] = []) => {
      if (sql.includes('FROM sales.quotations q') && sql.includes('FOR UPDATE OF q')) {
        return source ? [source] : [];
      }
      if (sql.includes('FROM core.companies')) {
        return [{ code: 'CM', is_active: true }];
      }
      if (sql.includes('pg_advisory_xact_lock')) {
        return [];
      }
      if (sql.includes('WHERE number LIKE $1')) {
        return [];
      }
      if (sql.includes('INSERT INTO sales.quotations')) {
        inserted.push({ sql, params });
        return [{ id: 'new-revision-id' }];
      }
      if (sql.includes('FROM sales.quotation_external_groups WHERE quotation_id')) {
        return opts.groups ?? [];
      }
      if (sql.includes('FROM sales.quotation_external_parts WHERE group_id')) {
        return opts.parts ?? [];
      }
      if (sql.includes('INSERT INTO sales.quotation_external_groups')) {
        groupInserts.push({ sql, params });
        return [{ id: `new-group-${inserted.length}` }];
      }
      if (sql.includes('INSERT INTO sales.quotation_external_parts')) {
        return [{ id: `new-part-${inserted.length}` }];
      }
      if (sql.includes('FROM sales.quotation_lines WHERE quotation_id')) {
        return opts.lines ?? [{ line_type: 'stock', quantity: 1 }];
      }
      if (sql.includes('INSERT INTO sales.quotation_lines')) {
        return [];
      }
      return [];
    },
  };
  const dataSource = { createQueryRunner: () => queryRunner } as unknown as ConstructorParameters<typeof QuotationService>[1];
  const spy = makeAssertPermissionSpy({ throwsFor: opts.throwsFor });
  const permissionsService = { assertPermission: spy.assertPermission } as unknown as ConstructorParameters<typeof QuotationService>[2];
  const service = new QuotationService({} as ConstructorParameters<typeof QuotationService>[0], dataSource, permissionsService);
  return { service, spy, inserted, groupInserts };
}

test('createRevision(): requires sales.revise -- sales.update alone does not authorize it', async () => {
  const { service } = makeRevisionService({ sourceStatus: 'sent', throwsFor: 'sales.revise' });
  await assert.rejects(() => service.createRevision('src-1', 'u1'), ForbiddenException);
});

test('createRevision(): a user without sales.revise cannot create a Revision even with sales.read', async () => {
  const { service, spy } = makeRevisionService({ sourceStatus: 'accepted', throwsFor: 'sales.revise' });
  await assert.rejects(() => service.createRevision('src-1', 'u1'), ForbiddenException);
  // sales.revise is checked first -- the rejection happens before sales.read
  // is even asked about, and well before the source row is touched.
  assert.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.revise' }]);
});

test('createRevision(): a user without access to the source quotation (sales.read) cannot create a Revision', async () => {
  const { service, spy } = makeRevisionService({ sourceStatus: 'sent', throwsFor: 'sales.read' });
  await assert.rejects(() => service.createRevision('src-1', 'u1'), ForbiddenException);
  assert.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.revise' }, { userId: 'u1', code: 'sales.read' }]);
});

test('createRevision(): a user with sales.revise and sales.read can create a Revision from a non-Draft source', async () => {
  const { service, spy } = makeRevisionService({ sourceStatus: 'accepted' });
  const result = await service.createRevision('src-1', 'u1');
  assert.deepEqual(spy.calls, [{ userId: 'u1', code: 'sales.revise' }, { userId: 'u1', code: 'sales.read' }]);
  assert.equal(result.status, 'draft');
  assert.equal(result.revisedFromId, 'src-1');
  assert.ok(result.number);
  assert.notEqual(result.id, 'src-1');
});

test('createRevision(): a Draft source is rejected (Drafts are edited directly, not revised)', async () => {
  const { service, inserted } = makeRevisionService({ sourceStatus: 'draft' });
  await assert.rejects(() => service.createRevision('src-1', 'u1'), BadRequestException);
  assert.deepEqual(inserted, []);
});

test('createRevision(): succeeds for a source with neither Parts nor priced CTL cost', async () => {
  const { service, inserted } = makeRevisionService({ sourceStatus: 'sent', lines: [] });
  await service.createRevision('src-1', 'u1');
  assert.equal(inserted.length, 1);
});

test('createRevision(): accepts a source with a priced CTL cost and no Part lines', async () => {
  const { service, inserted } = makeRevisionService({
    sourceStatus: 'sent',
    lines: [],
    ctlItems: [{ key: 'gasoline', included: true, price: 10 }],
  });
  await service.createRevision('src-1', 'u1');
  assert.equal(inserted.length, 1);
});

test('createRevision(): copies an overridden CTL price marker', async () => {
  const ctlItems = [{
    key: 'gasoline',
    label: 'Gasoline / Depreciation / Vehicles',
    included: true,
    cost: 500,
    price: 123.45,
    total: 132.09,
    priceOverridden: true,
  }];
  const { service, inserted } = makeRevisionService({ sourceStatus: 'sent', ctlItems });

  await service.createRevision('src-1', 'u1');

  const quotationInsert = inserted.find((query) => query.sql.includes('INSERT INTO sales.quotations'));
  assert.ok(quotationInsert);
  assert.deepEqual(JSON.parse(String(quotationInsert.params[22])), ctlItems);
});

test('createRevision(): preserves free-length Labour descriptions in ctl_items', async () => {
  const ctlItems = [{
    key: 'labour',
    included: true,
    price: 123,
    total: 123,
    days: 2,
    dayDescriptions: ['First', '', 'Third'],
  }];
  const { service, inserted } = makeRevisionService({ sourceStatus: 'sent', ctlItems });

  await service.createRevision('src-1', 'u1');

  const quotationInsert = inserted.find((query) => query.sql.includes('INSERT INTO sales.quotations'));
  assert.ok(quotationInsert);
  assert.deepEqual(JSON.parse(String(quotationInsert.params[22])), ctlItems);
});

test('createRevision(): a non-existent source quotation is a 404', async () => {
  const { service } = makeRevisionService({ sourceStatus: undefined });
  await assert.rejects(() => service.createRevision('missing', 'u1'), NotFoundException);
});

test('createRevision(): copies applicable business data onto the new Revision', async () => {
  const { service, inserted } = makeRevisionService({ sourceStatus: 'sent' });
  await service.createRevision('src-1', 'u1');
  assert.equal(inserted.length, 1);
  const params = inserted[0].params;
  // [number, client_id, issueDate, validUntil, subtotal, discount_type,
  //  discount_value, tax_rate, currency, notes, terms, project_id,
  //  vessel_id, description, location, parts_subtotal, shipping_total,
  //  import_tax_total, ctl_total, discount_amount, tax_amount, total,
  //  ctl_items, created_by, company_id, revised_from_id]
  assert.equal(params[1], 'client-1'); // client_id copied
  assert.equal(params[26], 'Source Customer'); // customer name copied
  assert.equal(params[9], 'source notes'); // notes copied
  assert.equal(params[10], 'source terms'); // terms copied
  assert.equal(params[11], 'project-1'); // project_id copied
  // claude_prompt.txt ("Link Quotations to Vessel + Project-of-that-Vessel"):
  // vessel_id is copied forward from the source row, same as project_id --
  // a Revision belongs to the same vessel its source did.
  assert.equal(params[12], 'vessel-1'); // vessel_id copied
  assert.equal(params[13], 'source description'); // description copied
  assert.equal(params[14], 'Phuket'); // location copied
  assert.equal(params[23], 'u1'); // created_by -- the Revision's own creator, not the source's
  assert.equal(params[24], 'company-1'); // company_id copied
  assert.equal(params[25], 'src-1'); // revised_from_id -- preserves the relationship
});

test('createRevision(): external groups and parts get fresh ids, re-linked to the new quotation', async () => {
  const { service } = makeRevisionService({
    sourceStatus: 'sent',
    groups: [{ id: 'old-group-1', source_type: 'import', source_name: 'Acme Co', sort_order: 0 }],
    parts: [{ id: 'old-part-1', group_id: 'old-group-1', part_name: 'Widget', qty: 2, sort_order: 0 }],
    lines: [{
      id: 'old-line-1', description: 'Widget', quantity: 2, unit_price: 50, sort_order: 0,
      line_type: 'external', external_group_id: 'old-group-1', external_part_id: 'old-part-1',
    }],
  });
  const result = await service.createRevision('src-1', 'u1');
  assert.equal(result.status, 'draft');
  // Does not throw despite the source's group/part/line ids never
  // appearing anywhere in the new quotation -- the old-id -> new-id
  // remap inside createRevision() is exercised without error.
});

// create() / replace() / update() -- vessel persistence and the
// project-must-belong-to-its-vessel validation added by claude_prompt.txt
// ("Link Quotations to Vessel + Project-of-that-Vessel"). `vessels` and
// `projectVessel` let each test control validateVesselProjectPair()'s two
// DB lookups independently of everything else these services' existing
// fakes already route.
function makeCreateService(opts: {
  vessels?: Record<string, true>;
  projectVessel?: Record<string, string | null>;
  unknownSupplierIds?: string[];
  existingGroups?: { id: string; supplier_id: string | null; source_name: string }[];
}) {
  const queries: QueryLog = [];
  const queryRunner = {
    connect: async () => {},
    startTransaction: async () => {},
    commitTransaction: async () => {},
    rollbackTransaction: async () => {},
    release: async () => {},
    query: async (sql: string, params: unknown[] = []) => {
      queries.push({ sql, params });
      if (sql.includes('FROM core.companies')) {
        return [{ id: params[0], code: 'CM', is_active: true }];
      }
      if (sql.includes('SELECT id FROM projects.vessels WHERE id')) {
        return opts.vessels?.[params[0] as string] ? [{ id: params[0] }] : [];
      }
      if (sql.includes('SELECT vessel_id FROM projects.projects WHERE id')) {
        const vesselId = opts.projectVessel?.[params[0] as string];
        return vesselId === undefined ? [] : [{ vessel_id: vesselId }];
      }
      if (sql.includes('pg_advisory_xact_lock') || sql.includes('WHERE number LIKE $1')) {
        return [];
      }
      if (sql.includes('INSERT INTO sales.quotations')) {
        return [{ id: 'new-quotation-id' }];
      }
      if (sql.includes('INSERT INTO sales.quotation_external_groups')) {
        return [{ id: 'new-group-id' }];
      }
      if (sql.includes('INSERT INTO sales.quotation_external_parts')) {
        return [{ id: 'new-part-id' }];
      }
      // claude_prompt.txt ("CHANGE 1: Link the supplier of an external
      // group to procurement.suppliers by id"): resolveGroupSupplier()'s
      // existence check. Any id is treated as a real supplier here (this
      // shared fake backs many unrelated create()/replace() tests that
      // never touch external groups at all, or that already expect
      // rejection for an unrelated reason before this lookup would ever
      // run) -- tests that specifically need an UNKNOWN supplierId
      // control that themselves via `opts.unknownSupplierIds`.
      if (sql.includes('SELECT name FROM procurement.suppliers WHERE id')) {
        return opts.unknownSupplierIds?.includes(params[0] as string)
          ? []
          : [{ name: `Supplier ${params[0]}` }];
      }
      if (sql.includes('SELECT id, supplier_id, source_name FROM sales.quotation_external_groups WHERE quotation_id')) {
        return opts.existingGroups ?? [];
      }
      return [];
    },
  };
  const dataSource = { createQueryRunner: () => queryRunner } as unknown as ConstructorParameters<typeof QuotationService>[1];
  const permissionsService = {} as unknown as ConstructorParameters<typeof QuotationService>[2];
  const service = new QuotationService({} as ConstructorParameters<typeof QuotationService>[0], dataSource, permissionsService);
  return { service, queries };
}

// Not cast `as never` here (unlike MINIMAL_REPLACE_DTO above) -- every use
// below spreads this object first, and spreading a `never`-typed value is
// a type error. Each call site casts the spread *result* to `as never`
// instead, which keeps the same "fake partial DTO" convention this file
// already uses.
const MINIMAL_CREATE_DTO = {
  customerName: 'Acme',
  quotationDate: '2026-11-14',
  clientId: '11111111-1111-1111-1111-111111111111',
  companyId: '22222222-2222-2222-2222-222222222222',
  items: [{ qty: 1 }],
};

const VESSEL_A = '33333333-3333-3333-3333-333333333333';
const VESSEL_B = '44444444-4444-4444-4444-444444444444';
const PROJECT_A = '55555555-5555-5555-5555-555555555555';

test('create(): rejects a quotation with neither a Part nor priced CTL Labour, even when Installation Included is true', async () => {
  const { service, queries } = makeCreateService({});
  await assert.rejects(
    () => service.create({
      ...MINIMAL_CREATE_DTO,
      items: [],
      externalGroups: [{ sourceName: 'Supplier', installationIncluded: true, parts: [] }],
    } as never, 'u1'),
    (err: unknown) => {
      assert.ok(err instanceof BadRequestException);
      assert.deepEqual(err.getResponse(), { error: 'At least one Part or Labor is required' });
      return true;
    },
  );
  assert.equal(queries.some((query) => query.sql.includes('INSERT INTO sales.quotations')), false);
});

test('create(): accepts Parts only', async () => {
  const { service } = makeCreateService({});
  const result = await service.create({ ...MINIMAL_CREATE_DTO } as never, 'u1');
  assert.equal(result.status, 'draft');
});

test('create(): accepts a Supplier Group Part only', async () => {
  const { service } = makeCreateService({});
  const result = await service.create({
    ...MINIMAL_CREATE_DTO,
    items: [],
    externalGroups: [{
      sourceName: 'Supplier',
      supplierId: '66666666-6666-6666-6666-666666666666',
      parts: [{ partName: 'Widget', qty: 1, unit: 'ea', unitPrice: 10 }],
    }],
  } as never, 'u1');
  assert.equal(result.status, 'draft');
});

test('create(): accepts priced CTL Labour only', async () => {
  const { service } = makeCreateService({});
  const result = await service.create({
    ...MINIMAL_CREATE_DTO,
    items: [],
    ctlState: { labour: { included: true, price: 10 } },
  } as never, 'u1');
  assert.equal(result.status, 'draft');
});

test('create(): accepts Parts and priced CTL Labour together', async () => {
  const { service } = makeCreateService({});
  const result = await service.create({
    ...MINIMAL_CREATE_DTO,
    ctlState: { labour: { included: true, price: 10 } },
  } as never, 'u1');
  assert.equal(result.status, 'draft');
});

test('create(): accepts any included priced CTL cost row, including a non-Labour row', async () => {
  const { service } = makeCreateService({});
  const result = await service.create({
    ...MINIMAL_CREATE_DTO,
    items: [],
    ctlState: { gasoline: { included: true, price: 10 } },
  } as never, 'u1');
  assert.equal(result.status, 'draft');
});

test('create(): persists an overridden CTL price and marker in ctl_items', async () => {
  const { service, queries } = makeCreateService({});
  await service.create({
    ...MINIMAL_CREATE_DTO,
    items: [],
    ctlState: {
      gasoline: {
        included: true,
        cost: 500,
        price: 123.45,
        total: 132.09,
        days: 1,
        ratePerDay: 500,
        priceOverridden: true,
      },
    },
    totals: { ctlTotal: 132.09 },
  } as never, 'u1');

  const insert = queries.find((query) => query.sql.includes('INSERT INTO sales.quotations'));
  assert.ok(insert);
  const storedCtlItems = JSON.parse(String(insert.params[23]));
  assert.equal(storedCtlItems[0].price, 123.45);
  assert.equal(storedCtlItems[0].total, 132.09);
  assert.equal(storedCtlItems[0].priceOverridden, true);
});

test('create(): rejects a CTL cost row when it is unticked or has zero Base Price', async () => {
  for (const cost of [
    { included: false, price: 10 },
    { included: true, price: 0 },
  ]) {
    const { service, queries } = makeCreateService({});
    await assert.rejects(
      () => service.create({
        ...MINIMAL_CREATE_DTO,
        items: [],
        ctlState: { gasoline: cost },
      } as never, 'u1'),
      BadRequestException,
    );
    assert.equal(queries.some((query) => query.sql.includes('INSERT INTO sales.quotations')), false);
  }
});

test('create(): requires and persists customerName without requiring a linked client', async () => {
  const { service, queries } = makeCreateService({});
  await service.create({ ...MINIMAL_CREATE_DTO, clientId: undefined, customerName: '  Walk-in Customer  ' } as never, 'u1');
  const insertCall = queries.find((q) => q.sql.includes('INSERT INTO sales.quotations'));
  assert.ok(insertCall?.sql.includes('customer_name'));
  assert.equal(insertCall?.params[1], null); // client_id may be unlinked
  assert.equal(insertCall?.params[26], 'Walk-in Customer'); // standalone name is persisted
});

test('create(): rejects a blank customerName even when clientId is absent', async () => {
  const { service } = makeCreateService({});
  await assert.rejects(
    () => service.create({ ...MINIMAL_CREATE_DTO, clientId: undefined, customerName: '   ' } as never, 'u1'),
    BadRequestException,
  );
});

test('create(): persists vesselId (no project) when the vessel exists', async () => {
  const { service, queries } = makeCreateService({ vessels: { [VESSEL_A]: true } });
  const result = await service.create({ ...MINIMAL_CREATE_DTO, vesselId: VESSEL_A } as never, 'u1');
  assert.ok(result.id);
  const insertCall = queries.find((q) => q.sql.includes('INSERT INTO sales.quotations'));
  // vessel_id is the 14th bound param (index 13), right after project_id --
  // see the INSERT's own column list.
  assert.equal(insertCall?.params[13], VESSEL_A);
  assert.equal(insertCall?.params[12], null); // project_id stays null -- none was sent
});

test('create(): rejects a vesselId that does not refer to an existing vessel', async () => {
  const { service } = makeCreateService({ vessels: {} });
  await assert.rejects(
    () => service.create({ ...MINIMAL_CREATE_DTO, vesselId: VESSEL_A } as never, 'u1'),
    BadRequestException,
  );
});

test('create(): rejects a projectId sent without a vesselId', async () => {
  const { service } = makeCreateService({ projectVessel: { [PROJECT_A]: VESSEL_A } });
  await assert.rejects(
    () => service.create({ ...MINIMAL_CREATE_DTO, projectId: PROJECT_A } as never, 'u1'),
    BadRequestException,
  );
});

test('create(): rejects a projectId whose own vessel_id does not match the selected vesselId', async () => {
  const { service } = makeCreateService({
    vessels: { [VESSEL_A]: true, [VESSEL_B]: true },
    projectVessel: { [PROJECT_A]: VESSEL_B }, // the project actually belongs to vessel B
  });
  await assert.rejects(
    () => service.create({ ...MINIMAL_CREATE_DTO, vesselId: VESSEL_A, projectId: PROJECT_A } as never, 'u1'),
    BadRequestException,
  );
});

test('create(): accepts and persists a matching vesselId + projectId pair', async () => {
  const { service, queries } = makeCreateService({
    vessels: { [VESSEL_A]: true },
    projectVessel: { [PROJECT_A]: VESSEL_A },
  });
  const result = await service.create({ ...MINIMAL_CREATE_DTO, vesselId: VESSEL_A, projectId: PROJECT_A } as never, 'u1');
  assert.ok(result.id);
  const insertCall = queries.find((q) => q.sql.includes('INSERT INTO sales.quotations'));
  assert.equal(insertCall?.params[12], PROJECT_A);
  assert.equal(insertCall?.params[13], VESSEL_A);
});

// create() above exercises validateVesselProjectPair()'s full matrix
// (missing vessel, missing vesselId-with-projectId, mismatched pair,
// matching pair) -- the shared helper every write path calls. These two
// tests confirm it is actually wired into replace() and update() too,
// not that the logic itself differs: makeReplaceService/makeUpdateService
// have no fake branch for the new vessel/project lookups, so they fall
// through to that fake's own default (`return []`), which the validator
// reads as "doesn't exist" -- a BadRequestException either way confirms
// the call happened before the write.
test('replace(): validateVesselProjectPair runs before the UPDATE -- an unknown vesselId is rejected', async () => {
  const { service } = makeReplaceService({ currentStatus: 'draft' });
  // MINIMAL_REPLACE_DTO itself is cast `as never` (declared above), so it
  // can't be spread -- fields repeated inline instead.
  const dto = {
    customerName: 'Acme',
    quotationDate: '2026-11-14',
    clientId: '11111111-1111-1111-1111-111111111111',
    companyId: '22222222-2222-2222-2222-222222222222',
    vesselId: VESSEL_A,
  } as never;
  await assert.rejects(() => service.replace('q1', dto, 'u1'), BadRequestException);
});

test('update() (PATCH): rejects a projectId sent without a vesselId on an accessible Draft', async () => {
  const { service } = makeUpdateService({ currentStatus: 'draft' });
  // makeUpdateService's fake manager.query has no branch for the new
  // vessel/project lookups and falls through to `return []`, which is
  // exactly "projectId does not refer to an existing project" -- still a
  // BadRequestException, confirming validateVesselProjectPair() is wired
  // into update()'s transaction before the repository write.
  await assert.rejects(
    () => service.update('q1', { projectId: PROJECT_A } as never, 'u1'),
    BadRequestException,
  );
});

test('createRevision(): the source quotation itself is never written to', async () => {
  const { service } = makeRevisionService({ sourceStatus: 'accepted' });
  await service.createRevision('src-1', 'u1');
  // The only SQL touching sales.quotations besides the locking SELECT and
  // the brand-new INSERT is asserted implicitly: makeRevisionService's
  // fake queryRunner has no UPDATE-handling branch for
  // "sales.quotations" at all -- if createRevision() ever issued one, it
  // would fall through to the default `return []` and the test would
  // still pass, so the real guarantee is structural (read via code
  // review: createRevision() contains no UPDATE/DELETE statement
  // targeting sales.quotations), not something this fake can independently
  // enforce. Documented here rather than silently assumed.
});

// claude_prompt.txt ("CHANGE 1: Link the supplier of an external group to
// procurement.suppliers by id"), "Verify" items 2 and 3 (the migration's
// own backfill rule, item 1, has its own dedicated spec file next to the
// migration: 1796206000000-quotation-external-group-supplier-backfill.spec.ts,
// since it cannot be exercised through this service's fakes at all).

function findGroupInsertParams(queries: QueryLog): unknown[] {
  const insert = queries.find((q) => q.sql.includes('INSERT INTO sales.quotation_external_groups'));
  assert.ok(insert, 'expected an INSERT INTO sales.quotation_external_groups');
  return insert!.params;
}

test('create(): saving a group with supplierId sets source_name to that supplier\'s own name (a snapshot), not whatever sourceName text was sent', async () => {
  const { service, queries } = makeCreateService({});
  const supplierId = '77777777-7777-7777-7777-777777777777';
  await service.create({
    ...MINIMAL_CREATE_DTO,
    items: [],
    externalGroups: [{
      sourceName: 'this text should be overwritten',
      supplierId,
      parts: [{ partName: 'Widget', qty: 1, unit: 'ea', unitPrice: 10 }],
    }],
  } as never, 'u1');

  const params = findGroupInsertParams(queries);
  // Column order: quotation_id, source_type, source_name, supplier_id, ...
  assert.equal(params[2], `Supplier ${supplierId}`); // the fake's own resolved supplier name, not the sent text
  assert.equal(params[3], supplierId);
});

test('create(): an unknown supplierId is rejected with a clear error, before the group is ever inserted', async () => {
  const supplierId = '88888888-8888-8888-8888-888888888888';
  const { service, queries } = makeCreateService({ unknownSupplierIds: [supplierId] });
  await assert.rejects(
    () => service.create({
      ...MINIMAL_CREATE_DTO,
      items: [],
      externalGroups: [{ sourceName: 'x', supplierId, parts: [{ partName: 'Widget', qty: 1, unit: 'ea', unitPrice: 10 }] }],
    } as never, 'u1'),
    (err: unknown) => {
      assert.ok(err instanceof BadRequestException);
      assert.deepEqual(err.getResponse(), { error: `Supplier ${supplierId} not found` });
      return true;
    },
  );
  assert.equal(queries.some((q) => q.sql.includes('INSERT INTO sales.quotation_external_groups')), false);
});

test('create(): a brand-new group with no supplierId at all is rejected -- "creating a new group requires a supplierId"', async () => {
  const { service } = makeCreateService({});
  await assert.rejects(
    () => service.create({
      ...MINIMAL_CREATE_DTO,
      items: [],
      externalGroups: [{ sourceName: 'x', parts: [{ partName: 'Widget', qty: 1, unit: 'ea', unitPrice: 10 }] }],
    } as never, 'u1'),
    (err: unknown) => {
      assert.ok(err instanceof BadRequestException);
      assert.deepEqual(err.getResponse(), { error: 'supplierId is required when creating a new external group' });
      return true;
    },
  );
});

test('replace(): updating an existing group whose supplier_id is NULL, with no supplierId in the payload, succeeds and keeps its stored source_name untouched', async () => {
  const existingGroupId = '99999999-9999-9999-9999-999999999999';
  const { service, queries } = makeReplaceService({
    currentStatus: 'draft',
    existingGroups: [{ id: existingGroupId, supplier_id: null, source_name: 'Legacy Free-Text Supplier' }],
  });

  const result = await service.replace('q1', {
    customerName: 'Acme',
    quotationDate: '2026-11-14',
    clientId: '11111111-1111-1111-1111-111111111111',
    companyId: '22222222-2222-2222-2222-222222222222',
    items: [],
    externalGroups: [{
      id: existingGroupId, // matches the existing row -- this is an UPDATE of it, not a new group
      sourceName: 'ignored text, should not be used since supplierId is absent',
      parts: [{ partName: 'Widget', qty: 1, unit: 'ea', unitPrice: 10 }],
    }],
  } as never, 'u1');

  assert.equal(result.status, 'draft');
  const params = findGroupInsertParams(queries);
  assert.equal(params[2], 'Legacy Free-Text Supplier'); // carried forward from the existing row, not the sent text
  assert.equal(params[3], null); // supplier_id stays NULL
});

test('replace(): choosing a supplier on a previously-NULL-supplier_id group sets both supplier_id and source_name', async () => {
  const existingGroupId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const supplierId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  const { service, queries } = makeReplaceService({
    currentStatus: 'draft',
    existingGroups: [{ id: existingGroupId, supplier_id: null, source_name: 'Legacy Free-Text Supplier' }],
  });

  await service.replace('q1', {
    customerName: 'Acme',
    quotationDate: '2026-11-14',
    clientId: '11111111-1111-1111-1111-111111111111',
    companyId: '22222222-2222-2222-2222-222222222222',
    items: [],
    externalGroups: [{
      id: existingGroupId,
      sourceName: 'ignored, supplierId wins',
      supplierId,
      parts: [{ partName: 'Widget', qty: 1, unit: 'ea', unitPrice: 10 }],
    }],
  } as never, 'u1');

  const params = findGroupInsertParams(queries);
  assert.equal(params[2], `Supplier ${supplierId}`);
  assert.equal(params[3], supplierId);
});

test('replace(): a brand-new group added during this edit (no matching existing row) still requires a supplierId, even though OTHER groups in the same save are pre-existing', async () => {
  const existingGroupId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  const { service } = makeReplaceService({
    currentStatus: 'draft',
    existingGroups: [{ id: existingGroupId, supplier_id: 'dddddddd-dddd-dddd-dddd-dddddddddddd', source_name: 'Supplier dddddddd-dddd-dddd-dddd-dddddddddddd' }],
  });

  await assert.rejects(
    () => service.replace('q1', {
      customerName: 'Acme',
      quotationDate: '2026-11-14',
      clientId: '11111111-1111-1111-1111-111111111111',
      companyId: '22222222-2222-2222-2222-222222222222',
      items: [],
      externalGroups: [
        { id: existingGroupId, sourceName: 'kept', parts: [{ partName: 'Widget', qty: 1, unit: 'ea', unitPrice: 10 }] },
        { sourceName: 'brand new, no id, no supplierId', parts: [{ partName: 'Gadget', qty: 1, unit: 'ea', unitPrice: 5 }] },
      ],
    } as never, 'u1'),
    (err: unknown) => {
      assert.ok(err instanceof BadRequestException);
      assert.deepEqual(err.getResponse(), { error: 'supplierId is required when creating a new external group' });
      return true;
    },
  );
});

test('createRevision(): copies supplier_id straight through, unchanged, with no new validation', async () => {
  const supplierId = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
  const { service, groupInserts } = makeRevisionService({
    sourceStatus: 'sent',
    groups: [{ id: 'old-group-1', source_type: 'import', source_name: 'Acme Co', supplier_id: supplierId, sort_order: 0 }],
    parts: [],
    lines: [],
  });
  await service.createRevision('src-1', 'u1');

  assert.equal(groupInserts.length, 1);
  // Column order: quotation_id, source_type, source_name, supplier_id, ...
  assert.equal(groupInserts[0].params[3], supplierId);
});

test('createRevision(): a source group with a NULL supplier_id copies through as NULL, not rejected or defaulted', async () => {
  const { service, groupInserts } = makeRevisionService({
    sourceStatus: 'sent',
    groups: [{ id: 'old-group-1', source_type: 'import', source_name: "P'Pia", supplier_id: null, sort_order: 0 }],
    parts: [],
    lines: [],
  });
  await service.createRevision('src-1', 'u1');

  assert.equal(groupInserts.length, 1);
  assert.equal(groupInserts[0].params[2], "P'Pia");
  assert.equal(groupInserts[0].params[3], null);
});

// PAYMENT_WORK_STATUS_SPEC.md: accepting starts payment / work tracking; payment-status and work-status endpoints
test('updateStatus: accepting sets unpaid / in_progress and the acting user in the same UPDATE', async () => {
  const { service, queryRunner } = makeUpdateStatusService({ currentStatus: 'sent' });
  await service.updateStatus('q1', 'accepted', 'u1');
  const update = queryRunner.queries.find((q) => q.sql.includes('UPDATE sales.quotations'))!;
  assert.match(update.sql, /payment_status = CASE WHEN \$2::sales\.quotation_status = 'accepted' THEN 'unpaid'/);
  assert.match(update.sql, /work_status = CASE WHEN \$2::sales\.quotation_status = 'accepted' THEN 'in_progress'/);
  assert.match(update.sql, /payment_status_updated_by = CASE WHEN \$2::sales\.quotation_status = 'accepted' THEN \$3::uuid/);
  assert.match(update.sql, /work_status_updated_by = CASE WHEN \$2::sales\.quotation_status = 'accepted' THEN \$3::uuid/);
  assert.deepEqual(update.params, ['q1', 'accepted', 'u1']);
});

function makeProgressService(current?: { status: string; payment_status: string | null; work_status: string | null }) {
  const queries: QueryLog = [];
  const state = { committed: false, rolledBack: false };
  const queryRunner = {
    connect: async () => {},
    startTransaction: async () => {},
    commitTransaction: async () => { state.committed = true; },
    rollbackTransaction: async () => { state.rolledBack = true; },
    release: async () => {},
    query: async (sql: string, params: unknown[] = []) => {
      queries.push({ sql, params });
      if (sql.includes('SELECT status, payment_status, work_status FROM sales.quotations')) return current ? [current] : [];
      if (sql.includes('SELECT q.id, q.number, q.status')) return [{ id: params[0], number: 'QTM2611001', status: 'accepted' }];
      return [];
    },
  };
  const dataSource = { createQueryRunner: () => queryRunner } as unknown as ConstructorParameters<typeof QuotationService>[1];
  const service = new QuotationService({} as ConstructorParameters<typeof QuotationService>[0], dataSource, {} as ConstructorParameters<typeof QuotationService>[2]);
  const updates = () => queries.filter((q) => q.sql.includes('UPDATE sales.quotations'));
  return { service, queries, updates, state };
}

const OPEN_JOB = { status: 'accepted', payment_status: 'unpaid', work_status: 'in_progress' };

async function rejectsWithCode(fn: () => Promise<unknown>, type: typeof BadRequestException | typeof ForbiddenException, code: string) {
  await assert.rejects(fn, (err: unknown) => {
    assert.ok(err instanceof type);
    assert.equal(((err as BadRequestException).getResponse() as { errorCode: string }).errorCode, code);
    return true;
  });
}

test('updatePaymentStatus: an unknown value is rejected before any query', async () => {
  const { service, queries } = makeProgressService(OPEN_JOB);
  await rejectsWithCode(() => service.updatePaymentStatus('q1', 'half_paid', 'u1'), BadRequestException, 'INVALID_PAYMENT_STATUS');
  assert.equal(queries.length, 0);
});

test('updatePaymentStatus: an open job is updated with the value, time and acting user, then committed', async () => {
  const { service, updates, state } = makeProgressService(OPEN_JOB);
  const result = await service.updatePaymentStatus('q1', 'deposit_paid', 'u1');
  assert.equal(result?.id, 'q1');
  assert.equal(updates().length, 1);
  assert.deepEqual(updates()[0].params, ['q1', 'deposit_paid', 'u1']);
  assert.match(updates()[0].sql, /payment_status_updated_at = now\(\)/);
  assert.ok(state.committed);
});

test('updatePaymentStatus: a quotation that is not accepted is rejected, no UPDATE', async () => {
  for (const status of ['draft', 'sent', 'rejected', 'expired']) {
    const { service, updates, state } = makeProgressService({ status, payment_status: null, work_status: null });
    await rejectsWithCode(() => service.updatePaymentStatus('q1', 'unpaid', 'u1'), ForbiddenException, 'QUOTATION_NOT_ACCEPTED');
    assert.equal(updates().length, 0);
    assert.ok(state.rolledBack);
  }
});

test('updatePaymentStatus: locked after the job is completed or cancelled', async () => {
  for (const work of ['completed', 'cancelled']) {
    const { service, updates } = makeProgressService({ status: 'accepted', payment_status: 'paid_in_full', work_status: work });
    await rejectsWithCode(() => service.updatePaymentStatus('q1', 'unpaid', 'u1'), ForbiddenException, 'WORK_STATUS_FINAL');
    assert.equal(updates().length, 0);
  }
});

test('updatePaymentStatus: unknown quotation returns null', async () => {
  const { service, state } = makeProgressService(undefined);
  assert.equal(await service.updatePaymentStatus('q1', 'unpaid', 'u1'), null);
  assert.ok(state.rolledBack);
});

test('updateWorkStatus: only completed / cancelled can be requested', async () => {
  const { service, queries } = makeProgressService(OPEN_JOB);
  await rejectsWithCode(() => service.updateWorkStatus('q1', 'in_progress', undefined, 'u1'), BadRequestException, 'INVALID_WORK_STATUS');
  assert.equal(queries.length, 0);
});

test('updateWorkStatus: completing requires paid in full', async () => {
  for (const payment of ['unpaid', 'deposit_paid']) {
    const { service, updates } = makeProgressService({ status: 'accepted', payment_status: payment, work_status: 'in_progress' });
    await rejectsWithCode(() => service.updateWorkStatus('q1', 'completed', undefined, 'u1'), ForbiddenException, 'PAYMENT_NOT_COMPLETE');
    assert.equal(updates().length, 0);
  }
});

test('updateWorkStatus: completing a paid-in-full job stores no cancel reason', async () => {
  const { service, updates, state } = makeProgressService({ status: 'accepted', payment_status: 'paid_in_full', work_status: 'in_progress' });
  await service.updateWorkStatus('q1', 'completed', 'ignored', 'u1');
  assert.deepEqual(updates()[0].params, ['q1', 'completed', 'u1', null]);
  assert.ok(state.committed);
});

test('updateWorkStatus: cancelling requires a non-blank reason of at most 500 characters', async () => {
  const { service, queries } = makeProgressService(OPEN_JOB);
  await rejectsWithCode(() => service.updateWorkStatus('q1', 'cancelled', undefined, 'u1'), BadRequestException, 'CANCEL_REASON_REQUIRED');
  await rejectsWithCode(() => service.updateWorkStatus('q1', 'cancelled', '   ', 'u1'), BadRequestException, 'CANCEL_REASON_REQUIRED');
  await rejectsWithCode(() => service.updateWorkStatus('q1', 'cancelled', 'x'.repeat(501), 'u1'), BadRequestException, 'CANCEL_REASON_TOO_LONG');
  assert.equal(queries.length, 0);
});

test('updateWorkStatus: cancelling an open job (any payment status) stores the trimmed reason', async () => {
  const { service, updates } = makeProgressService({ status: 'accepted', payment_status: 'deposit_paid', work_status: 'in_progress' });
  await service.updateWorkStatus('q1', 'cancelled', '  customer withdrew  ', 'u1');
  assert.deepEqual(updates()[0].params, ['q1', 'cancelled', 'u1', 'customer withdrew']);
  assert.match(updates()[0].sql, /work_status_updated_at = now\(\)/);
});

test('updateWorkStatus: completed and cancelled are final, and only accepted quotations qualify', async () => {
  for (const work of ['completed', 'cancelled']) {
    const { service, updates } = makeProgressService({ status: 'accepted', payment_status: 'paid_in_full', work_status: work });
    await rejectsWithCode(() => service.updateWorkStatus('q1', 'cancelled', 'again', 'u1'), ForbiddenException, 'WORK_STATUS_FINAL');
    assert.equal(updates().length, 0);
  }
  const { service } = makeProgressService({ status: 'sent', payment_status: null, work_status: null });
  await rejectsWithCode(() => service.updateWorkStatus('q1', 'cancelled', 'x', 'u1'), ForbiddenException, 'QUOTATION_NOT_ACCEPTED');
});
