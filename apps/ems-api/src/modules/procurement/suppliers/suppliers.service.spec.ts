import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { BadRequestException } from '@nestjs/common';
import { FindOperator } from 'typeorm';
import { SupplierService } from './suppliers.service';
import { Supplier, SupplierStatus } from './entities/supplier.entity';
import { SupplierBankAccount } from './entities/supplier-bank-account.entity';
import { SupplierBrand } from './entities/supplier-brand.entity';
import { Brand } from '../../inventory/brands/entities/brand.entity';
import type { CreateSupplierDto } from './dto/create-supplier.dto';
import type { UpdateSupplierDto } from './dto/update-supplier.dto';

// claude_prompt.txt ("Implement Supplier Create and Update APIs"): this
// repo's established node:test convention (quotations.service.spec.ts) is
// plain fakes, no mocking library -- but that file's service only ever
// issues raw `queryRunner.query(sql, params)` calls, trivially faked by
// matching on a SQL substring. SupplierService instead calls
// `manager.getRepository(Entity).find/save/update/remove`, the real
// TypeORM Repository surface, so the fake here has to implement that small
// slice of it against a plain in-memory Map per entity -- still "no
// mocking library," just a wider fake surface.
//
// This fake deliberately has NO commit/rollback semantics (no draft/merge
// staging) -- every write lands directly in the shared Map regardless of
// whether the test later calls commitTransaction or rollbackTransaction.
// That is intentional, not an oversight: a hand-rolled draft/commit
// simulator would just be asserting its own designed-in behavior back at
// itself ("the mock that makes it look like the database transaction was
// verified when it wasn't" -- app-attendance.service.transaction.
// integration.spec.ts's own header comment, which explicitly forbids
// this). Real rollback-on-DB-failure is verified for real, against a real
// disposable Postgres database, in suppliers.service.transaction.
// integration.spec.ts instead. This file covers every OTHER required
// scenario: the diffing/validation logic that runs before a real
// transaction would ever be opened for real.

type Row = Record<string, unknown> & { id?: string };

function matchOne(rowValue: unknown, whereValue: unknown): boolean {
  if (whereValue instanceof FindOperator) {
    if (whereValue.type === 'in') {
      return (whereValue.value as unknown[]).includes(rowValue);
    }
    // [Complete Supplier CRUD API Responses] findAll()'s `search` param
    // uses ILike(`%${search}%`) -- a real SQL case-insensitive substring
    // match, approximated here the same way.
    if (whereValue.type === 'ilike') {
      const pattern = String(whereValue.value).replace(/^%|%$/g, '').toLowerCase();
      return typeof rowValue === 'string' && rowValue.toLowerCase().includes(pattern);
    }
    throw new Error(`fake repo does not support FindOperator type: ${whereValue.type}`);
  }
  return rowValue === whereValue;
}

function matchesWhere(row: Row, where: Record<string, unknown> | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, value]) => matchOne(row[key], value));
}

class FakeRepo<T extends Row> {
  rows = new Map<string, T>();
  calls = { find: 0, findOne: 0, save: 0, update: 0, remove: 0 };
  private clock = 0;

  find(options?: { where?: Record<string, unknown>; order?: Record<string, 'ASC' | 'DESC'> }): Promise<T[]> {
    this.calls.find++;
    let result = [...this.rows.values()].filter((r) => matchesWhere(r, options?.where));
    const orderKey = options?.order ? Object.keys(options.order)[0] : undefined;
    if (orderKey) {
      const dir = options!.order![orderKey] === 'DESC' ? -1 : 1;
      result = result.sort((a, b) => ((a[orderKey] as number) - (b[orderKey] as number)) * dir);
    }
    return Promise.resolve(result);
  }

  findOne(options?: { where?: Record<string, unknown> }): Promise<T | null> {
    this.calls.findOne++;
    const found = [...this.rows.values()].find((r) => matchesWhere(r, options?.where));
    return Promise.resolve(found ?? null);
  }

  create(partial: Partial<T>): T {
    return { ...partial } as T;
  }

  save(entity: T): Promise<T> {
    this.calls.save++;
    const withId = { ...entity } as unknown as Row;
    if (!withId.id) withId.id = randomUUID();
    if ('createdAt' in withId) withId.createdAt = withId.createdAt ?? this.clock++;
    this.rows.set(withId.id, withId as unknown as T);
    return Promise.resolve(withId as unknown as T);
  }

  // Test setup helper (not part of the Repository surface): seed a raw row
  // directly, bypassing save()'s id-generation -- every seeded fixture
  // already carries its own id.
  seed(row: Row & { id: string }): void {
    this.rows.set(row.id, row as unknown as T);
  }

  update(criteria: Record<string, unknown>, partial: Partial<T>): Promise<void> {
    this.calls.update++;
    const definedPartial = Object.fromEntries(Object.entries(partial).filter(([, v]) => v !== undefined));
    for (const row of this.rows.values()) {
      if (matchesWhere(row, criteria)) Object.assign(row, definedPartial);
    }
    return Promise.resolve();
  }

  remove(entities: T[]): Promise<void> {
    this.calls.remove++;
    for (const e of entities) this.rows.delete(e.id as unknown as string);
    return Promise.resolve();
  }

  delete(criteria: Record<string, unknown>): Promise<void> {
    this.calls.remove++;
    for (const row of [...this.rows.values()]) {
      if (matchesWhere(row, criteria)) this.rows.delete((row as Row).id as string);
    }
    return Promise.resolve();
  }
}

function makeHarness() {
  const supplierRepo = new FakeRepo<Supplier & Row>();
  const bankRepo = new FakeRepo<SupplierBankAccount & Row>();
  const brandLinkRepo = new FakeRepo<SupplierBrand & Row>();
  const brandRepo = new FakeRepo<Brand & Row>();

  const reposByClass = new Map<unknown, FakeRepo<Row>>([
    [Supplier, supplierRepo as unknown as FakeRepo<Row>],
    [SupplierBankAccount, bankRepo as unknown as FakeRepo<Row>],
    [SupplierBrand, brandLinkRepo as unknown as FakeRepo<Row>],
    [Brand, brandRepo as unknown as FakeRepo<Row>],
  ]);

  const manager = {
    getRepository: (cls: unknown) => reposByClass.get(cls),
    findOne: (cls: unknown, options: unknown) => reposByClass.get(cls)!.findOne(options as never),
  };

  let commits = 0;
  let rollbacks = 0;
  const queryRunner = {
    connect: async () => {},
    startTransaction: async () => {},
    commitTransaction: async () => {
      commits++;
    },
    rollbackTransaction: async () => {
      rollbacks++;
    },
    release: async () => {},
    manager,
  };

  const dataSource = {
    createQueryRunner: () => queryRunner,
    manager,
  } as unknown as ConstructorParameters<typeof SupplierService>[1];

  const service = new SupplierService(
    supplierRepo as unknown as ConstructorParameters<typeof SupplierService>[0],
    dataSource,
  );

  return { service, supplierRepo, bankRepo, brandLinkRepo, brandRepo, getCommits: () => commits, getRollbacks: () => rollbacks };
}

function seedSupplier(repo: FakeRepo<Row>, overrides: Partial<Supplier> = {}): Supplier {
  const supplier = {
    id: randomUUID(),
    name: 'Acme Co',
    contactName: null,
    email: null,
    phone: null,
    website: null,
    address: null,
    city: null,
    country: null,
    category: null,
    status: SupplierStatus.ACTIVE,
    taxId: null,
    paymentTerms: null,
    rating: null,
    notes: null,
    abbreviation: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: randomUUID(),
    ...overrides,
  } as Supplier;
  repo.seed(supplier as unknown as Row & { id: string });
  return supplier;
}

function baseCreateDto(overrides: Partial<CreateSupplierDto> = {}): CreateSupplierDto {
  return {
    name: 'Acme Co',
    createdBy: randomUUID(),
    ...overrides,
  } as CreateSupplierDto;
}

// --- Test 1: create without bank accounts or brands ------------------------
test('create: a supplier with no bankAccounts/brandIds fields is created with empty collections', async () => {
  const { service, bankRepo, brandLinkRepo } = makeHarness();
  const result = await service.create(baseCreateDto());
  assert.equal(result.name, 'Acme Co');
  assert.deepEqual(result.bankAccounts, []);
  assert.deepEqual(result.brandIds, []);
  assert.equal(bankRepo.rows.size, 0);
  assert.equal(brandLinkRepo.rows.size, 0);
});

// --- Test 2: create with multiple bank accounts and brands ------------------
test('create: a supplier with multiple bank accounts and brands persists all of them, linked to the new supplier', async () => {
  const { service, bankRepo, brandLinkRepo, brandRepo } = makeHarness();
  const brandA = randomUUID();
  const brandB = randomUUID();
  brandRepo.seed({ id: brandA });
  brandRepo.seed({ id: brandB });

  const result = await service.create(
    baseCreateDto({
      bankAccounts: [
        { bankName: 'Kasikorn', bankAccountName: 'Acme Co', bankAccountNumber: '111' },
        { bankAccountName: 'Acme Co 2', bankAccountNumber: '222' },
      ],
      brandIds: [brandA, brandB],
    }),
  );

  assert.equal(result.bankAccounts.length, 2);
  assert.ok(result.bankAccounts.every((a) => a.supplierId === result.id));
  assert.deepEqual(new Set(result.brandIds), new Set([brandA, brandB]));
  assert.equal(bankRepo.rows.size, 2);
  assert.equal(brandLinkRepo.rows.size, 2);
});

// --- Test 7 (create side): invalid brand IDs are rejected, no writes happen -
test('create: an invalid brandId is rejected before any row is written', async () => {
  const { service, supplierRepo, bankRepo, brandLinkRepo } = makeHarness();
  await assert.rejects(
    () => service.create(baseCreateDto({ brandIds: [randomUUID()] })),
    BadRequestException,
  );
  assert.equal(supplierRepo.rows.size, 0);
  assert.equal(bankRepo.rows.size, 0);
  assert.equal(brandLinkRepo.rows.size, 0);
});

// --- Test 3: updating supplier fields ---------------------------------------
test('update: updating a scalar field leaves other scalar fields untouched', async () => {
  const { service, supplierRepo } = makeHarness();
  const supplier = seedSupplier(supplierRepo as unknown as FakeRepo<Row>, { taxId: 'TAX-1' });

  const result = await service.update(supplier.id, { name: 'New Name' } as UpdateSupplierDto);

  assert.equal(result?.name, 'New Name');
  assert.equal(result?.taxId, 'TAX-1');
});

// --- Test 4: adding, editing, and removing bank accounts --------------------
test('update: bankAccounts collection adds a new row, edits an existing row by id, and removes the row left out', async () => {
  const { service, supplierRepo, bankRepo } = makeHarness();
  const supplier = seedSupplier(supplierRepo as unknown as FakeRepo<Row>);
  const keep = randomUUID();
  const remove = randomUUID();
  bankRepo.seed({
    id: keep,
    supplierId: supplier.id,
    bankName: 'Old Bank',
    bankAccountName: 'Old Name',
    bankAccountNumber: '000',
  });
  bankRepo.seed({
    id: remove,
    supplierId: supplier.id,
    bankName: 'Gone Bank',
    bankAccountName: 'Gone',
    bankAccountNumber: '999',
  });

  await service.update(supplier.id, {
    bankAccounts: [
      { id: keep, bankName: 'Updated Bank', bankAccountName: 'Updated Name', bankAccountNumber: '111' },
      { bankAccountName: 'Brand New', bankAccountNumber: '222' },
    ],
  } as UpdateSupplierDto);

  assert.equal(bankRepo.rows.size, 2);
  assert.equal(bankRepo.rows.has(remove), false);
  const kept = bankRepo.rows.get(keep) as unknown as SupplierBankAccount;
  assert.equal(kept.bankAccountName, 'Updated Name');
  assert.equal(kept.bankAccountNumber, '111');
  const added = [...bankRepo.rows.values()].find((r) => (r as unknown as SupplierBankAccount).bankAccountName === 'Brand New');
  assert.ok(added, 'the id-less submitted item was inserted as a new row');
});

test('update: a bankAccounts.id that belongs to a different supplier is rejected', async () => {
  const { service, supplierRepo, bankRepo } = makeHarness();
  const supplierA = seedSupplier(supplierRepo as unknown as FakeRepo<Row>);
  const supplierB = seedSupplier(supplierRepo as unknown as FakeRepo<Row>);
  const otherId = randomUUID();
  bankRepo.seed({
    id: otherId,
    supplierId: supplierB.id,
    bankName: null,
    bankAccountName: 'B Bank',
    bankAccountNumber: '1',
  });

  await assert.rejects(
    () =>
      service.update(supplierA.id, {
        bankAccounts: [{ id: otherId, bankAccountName: 'Hijack', bankAccountNumber: '2' }],
      } as UpdateSupplierDto),
    BadRequestException,
  );
});

// --- Test 5: replacing associated brands ------------------------------------
test('update: brandIds collection adds new links and removes links left out, in one call', async () => {
  const { service, supplierRepo, brandLinkRepo, brandRepo } = makeHarness();
  const supplier = seedSupplier(supplierRepo as unknown as FakeRepo<Row>);
  const brandA = randomUUID();
  const brandB = randomUUID();
  const brandC = randomUUID();
  for (const id of [brandA, brandB, brandC]) brandRepo.seed({ id });
  brandLinkRepo.seed({ id: randomUUID(), supplierId: supplier.id, brandId: brandA });
  brandLinkRepo.seed({ id: randomUUID(), supplierId: supplier.id, brandId: brandB });

  await service.update(supplier.id, { brandIds: [brandB, brandC] } as UpdateSupplierDto);

  const links = [...brandLinkRepo.rows.values()].filter((r) => (r as unknown as SupplierBrand).supplierId === supplier.id);
  assert.deepEqual(new Set(links.map((l) => (l as unknown as SupplierBrand).brandId)), new Set([brandB, brandC]));
});

// --- Test 6: omitting bank account or brand fields preserves existing ------
test('update: omitting bankAccounts and brandIds entirely never touches either table', async () => {
  const { service, supplierRepo, bankRepo, brandLinkRepo, brandRepo } = makeHarness();
  const supplier = seedSupplier(supplierRepo as unknown as FakeRepo<Row>);
  const brandA = randomUUID();
  brandRepo.seed({ id: brandA });
  bankRepo.seed({
    id: randomUUID(),
    supplierId: supplier.id,
    bankName: 'Kept Bank',
    bankAccountName: 'Kept',
    bankAccountNumber: '1',
  });
  brandLinkRepo.seed({ id: randomUUID(), supplierId: supplier.id, brandId: brandA });
  bankRepo.calls = { find: 0, findOne: 0, save: 0, update: 0, remove: 0 };
  brandLinkRepo.calls = { find: 0, findOne: 0, save: 0, update: 0, remove: 0 };

  const result = await service.update(supplier.id, { name: 'Renamed Only' } as UpdateSupplierDto);

  // "Preserves existing records" means never mutated -- the response still
  // has to READ both tables to report the unchanged collections back to the
  // caller (loadDetails(), after commit), so only the write-shaped calls
  // (save/update/remove) are asserted at zero, not find/findOne.
  assert.equal(bankRepo.calls.save + bankRepo.calls.update + bankRepo.calls.remove, 0);
  assert.equal(brandLinkRepo.calls.save + brandLinkRepo.calls.update + brandLinkRepo.calls.remove, 0);
  assert.equal(result?.bankAccounts.length, 1);
  assert.deepEqual(result?.brandIds, [brandA]);
});

// --- Test 7 (update side): invalid brand IDs are rejected, no writes happen -
test('update: an invalid brandId is rejected before any write -- bank accounts/brand links/supplier fields all untouched', async () => {
  const { service, supplierRepo, bankRepo, brandLinkRepo } = makeHarness();
  const supplier = seedSupplier(supplierRepo as unknown as FakeRepo<Row>, { name: 'Original Name' });
  bankRepo.calls = { find: 0, findOne: 0, save: 0, update: 0, remove: 0 };
  brandLinkRepo.calls = { find: 0, findOne: 0, save: 0, update: 0, remove: 0 };

  await assert.rejects(
    () => service.update(supplier.id, { name: 'Should Not Apply', brandIds: [randomUUID()] } as UpdateSupplierDto),
    BadRequestException,
  );

  assert.equal((supplierRepo.rows.get(supplier.id) as unknown as Supplier).name, 'Original Name');
  assert.deepEqual(bankRepo.calls.save + bankRepo.calls.update + bankRepo.calls.remove, 0);
  assert.deepEqual(brandLinkRepo.calls.save + brandLinkRepo.calls.update + brandLinkRepo.calls.remove, 0);
});

// --- Test 9: existing supplier API behavior remains functional -------------
// [Complete Supplier CRUD API Responses] Strengthened, not just re-checked:
// findAll/findOne now also assert the (new) bankAccounts/brandIds shape,
// not only the pre-existing name/id/status/remove behavior.
test('findAll/findOne/remove: unchanged pre-existing behavior still works, now alongside bankAccounts/brandIds', async () => {
  const { service, supplierRepo } = makeHarness();
  const supplier = seedSupplier(supplierRepo as unknown as FakeRepo<Row>, { name: 'Zeta Co', status: SupplierStatus.ACTIVE });
  seedSupplier(supplierRepo as unknown as FakeRepo<Row>, { name: 'Other Co', status: SupplierStatus.INACTIVE });

  const all = await service.findAll();
  assert.equal(all.length, 2);
  assert.ok(all.every((s) => Array.isArray(s.bankAccounts) && Array.isArray(s.brandIds)));

  const byStatus = await service.findAll(undefined, SupplierStatus.ACTIVE);
  assert.equal(byStatus.length, 1);
  assert.equal(byStatus[0].name, 'Zeta Co');

  const found = await service.findOne(supplier.id);
  assert.equal(found?.id, supplier.id);

  await service.remove(supplier.id);
  assert.equal(supplierRepo.rows.has(supplier.id), false);
});

// --- "Supplier with no related records" (Complete Supplier CRUD API
// Responses, required test 3) -------------------------------------------
test('findAll/findOne: a supplier with no bank accounts or brands returns empty arrays, not null/undefined', async () => {
  const { service, supplierRepo } = makeHarness();
  const supplier = seedSupplier(supplierRepo as unknown as FakeRepo<Row>);

  const listed = await service.findAll();
  assert.deepEqual(listed[0].bankAccounts, []);
  assert.deepEqual(listed[0].brandIds, []);

  const found = await service.findOne(supplier.id);
  assert.deepEqual(found?.bankAccounts, []);
  assert.deepEqual(found?.brandIds, []);
});

// --- "Supplier detail with multiple bank accounts and brands" (required
// test 2) ------------------------------------------------------------------
test('findOne: returns every stored bank account field and every linked brandId for that one supplier', async () => {
  const { service, supplierRepo, bankRepo, brandLinkRepo, brandRepo } = makeHarness();
  const supplier = seedSupplier(supplierRepo as unknown as FakeRepo<Row>);
  const brandA = randomUUID();
  const brandB = randomUUID();
  brandRepo.seed({ id: brandA });
  brandRepo.seed({ id: brandB });
  bankRepo.seed({ id: randomUUID(), supplierId: supplier.id, bankName: 'Kasikorn', bankAccountName: 'Acme Co', bankAccountNumber: '111' });
  bankRepo.seed({ id: randomUUID(), supplierId: supplier.id, bankName: null, bankAccountName: 'Acme Co 2', bankAccountNumber: '222' });
  brandLinkRepo.seed({ id: randomUUID(), supplierId: supplier.id, brandId: brandA });
  brandLinkRepo.seed({ id: randomUUID(), supplierId: supplier.id, brandId: brandB });

  const found = await service.findOne(supplier.id);

  assert.equal(found?.bankAccounts.length, 2);
  const kasikorn = found?.bankAccounts.find((a) => a.bankAccountName === 'Acme Co');
  assert.equal(kasikorn?.bankName, 'Kasikorn');
  assert.equal(kasikorn?.bankAccountNumber, '111');
  assert.ok(kasikorn?.id, 'bank account id is returned, not stripped');
  const noBankName = found?.bankAccounts.find((a) => a.bankAccountName === 'Acme Co 2');
  assert.equal(noBankName?.bankName, null);
  assert.deepEqual(new Set(found?.brandIds), new Set([brandA, brandB]));
});

// --- "Supplier list with multiple bank accounts and brands" (required test
// 1) -- the batched loadDetailsForMany() must keep each supplier's own
// records scoped to it, never leaking another supplier's rows in. --------
test('findAll: each listed supplier gets only ITS OWN bank accounts and brand links, never another supplier\'s', async () => {
  const { service, supplierRepo, bankRepo, brandLinkRepo, brandRepo } = makeHarness();
  const supplierA = seedSupplier(supplierRepo as unknown as FakeRepo<Row>, { name: 'A Co' });
  const supplierB = seedSupplier(supplierRepo as unknown as FakeRepo<Row>, { name: 'B Co' });
  const brandX = randomUUID();
  const brandY = randomUUID();
  brandRepo.seed({ id: brandX });
  brandRepo.seed({ id: brandY });
  bankRepo.seed({ id: randomUUID(), supplierId: supplierA.id, bankName: null, bankAccountName: 'A Bank 1', bankAccountNumber: '1' });
  bankRepo.seed({ id: randomUUID(), supplierId: supplierA.id, bankName: null, bankAccountName: 'A Bank 2', bankAccountNumber: '2' });
  bankRepo.seed({ id: randomUUID(), supplierId: supplierB.id, bankName: null, bankAccountName: 'B Bank 1', bankAccountNumber: '3' });
  brandLinkRepo.seed({ id: randomUUID(), supplierId: supplierA.id, brandId: brandX });
  brandLinkRepo.seed({ id: randomUUID(), supplierId: supplierB.id, brandId: brandY });

  const all = await service.findAll();
  const a = all.find((s) => s.id === supplierA.id)!;
  const b = all.find((s) => s.id === supplierB.id)!;

  assert.equal(a.bankAccounts.length, 2);
  assert.ok(a.bankAccounts.every((acc) => acc.supplierId === supplierA.id));
  assert.deepEqual(a.brandIds, [brandX]);

  assert.equal(b.bankAccounts.length, 1);
  assert.equal(b.bankAccounts[0].bankAccountName, 'B Bank 1');
  assert.deepEqual(b.brandIds, [brandY]);
});

// --- "Search and status filters remain functional" (required test 4) ------
test('findAll: search and status filters still narrow the list correctly, with details attached to the filtered rows', async () => {
  const { service, supplierRepo, bankRepo } = makeHarness();
  const match = seedSupplier(supplierRepo as unknown as FakeRepo<Row>, { name: 'Marine Supplies Co', status: SupplierStatus.ACTIVE });
  seedSupplier(supplierRepo as unknown as FakeRepo<Row>, { name: 'Other Co', status: SupplierStatus.ACTIVE });
  seedSupplier(supplierRepo as unknown as FakeRepo<Row>, { name: 'Marine Parts Inc', status: SupplierStatus.INACTIVE });
  bankRepo.seed({ id: randomUUID(), supplierId: match.id, bankName: null, bankAccountName: 'Marine', bankAccountNumber: '1' });

  const bySearch = await service.findAll('marine');
  assert.equal(bySearch.length, 2);

  const bySearchAndStatus = await service.findAll('marine', SupplierStatus.ACTIVE);
  assert.equal(bySearchAndStatus.length, 1);
  assert.equal(bySearchAndStatus[0].id, match.id);
  assert.equal(bySearchAndStatus[0].bankAccounts.length, 1);
});

// Transaction mechanics (queryRunner commit/rollback invoked correctly on
// the success path) -- the REAL rollback-on-DB-failure guarantee is
// verified against a real disposable Postgres database in
// suppliers.service.transaction.integration.spec.ts, not here.
test('create: commits the transaction exactly once on success, never rolls back', async () => {
  const { service, getCommits, getRollbacks } = makeHarness();
  await service.create(baseCreateDto());
  assert.equal(getCommits(), 1);
  assert.equal(getRollbacks(), 0);
});

test('update: a missing supplier id rolls back (no-op) and returns null, without throwing', async () => {
  const { service, getCommits, getRollbacks } = makeHarness();
  const result = await service.update(randomUUID(), { name: 'x' } as UpdateSupplierDto);
  assert.equal(result, null);
  assert.equal(getRollbacks(), 1);
  assert.equal(getCommits(), 0);
});
