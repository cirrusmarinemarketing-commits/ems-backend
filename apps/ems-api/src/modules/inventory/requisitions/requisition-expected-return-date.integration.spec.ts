import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { RequisitionsService } from './requisitions.service';
import { Requisition } from './entities/requisition.entity';
import { RequisitionLine } from './entities/requisition-line.entity';
import { InventoryItem, ReturnPolicy } from '../items/entities/inventory-item.entity';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';

// [v232 -- Inventory Requisition Expected Return Date] Real DB, real
// RequisitionsService -- not mocks -- against a scratch database
// explicitly verified to NOT be cirrus_db, same established pattern as
// this session's other integration specs.
//
// [v232-R2 -- Fix Requisition PATCH Ownership Authorization]
// updateRequisition() gained a required `userId` parameter; every call
// below passes FK.adminUserId, the same id every requisition in this
// file is created with (createRequisition()'s own `requestedBy`), so
// each update call here is always the legitimate owner -- this file's
// own scope is field persistence/validation behavior, not authorization
// (see requisitions-patch-authorization.audit.spec.ts for the
// ownership-specific cases this task's own fix is about).
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let service: RequisitionsService;

const FK = {
  brandId: '5741b013-e4df-4a08-89e9-5e11c2d6351b',
  categoryId: '2271a7d1-9bb1-414b-88eb-d548ac5c2406',
  unitId: '483ad8ca-8be1-49dd-87a0-078063f575d8',
  companyId: '053fedf9-3d0d-49aa-b1aa-f7940edf16ca',
  adminUserId: '0a014319-191c-47cf-97a5-a1a173c201b7',
};

function uniquePartCode(): string {
  return 'V232' + randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase();
}

let itemsRepo: ReturnType<DataSource['getRepository']>;

async function createStockedItem(): Promise<{ id: string }> {
  const item = await itemsRepo.save(
    itemsRepo.create({
      description: 'v232 test item',
      partCode: uniquePartCode(),
      brandId: FK.brandId,
      categoryId: FK.categoryId,
      unitId: FK.unitId,
      companyId: FK.companyId,
      unitPrice: '10.00',
      returnPolicy: ReturnPolicy.NONE,
      createdBy: FK.adminUserId,
    }),
  );
  const [lotRow] = await dataSource.query(
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V232-TEST') RETURNING id`,
    [FK.adminUserId],
  );
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, 1000, 1, 1)`,
    [lotRow.id, item.id],
  );
  return { id: item.id };
}

before(async () => {
  if (SKIP) return;
  dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    entities: [Requisition, RequisitionLine, InventoryItem],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
  itemsRepo = dataSource.getRepository(InventoryItem);
  service = new RequisitionsService(dataSource, new RequestExpiryService(dataSource));
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

test('createRequisition(): omitted expectedReturnDate is stored as null (preserves existing behavior)', { skip: SKIP }, async () => {
  const item = await createStockedItem();
  const { requisition } = await service.createRequisition(
    { lines: [{ partId: item.id, quantity: 1 }] } as never,
    FK.adminUserId,
  );
  assert.equal(requisition.expectedReturnDate, null);
});

test('createRequisition(): an explicit expectedReturnDate is persisted', { skip: SKIP }, async () => {
  const item = await createStockedItem();
  const { requisition } = await service.createRequisition(
    { lines: [{ partId: item.id, quantity: 1 }], expectedReturnDate: '2026-12-20' } as never,
    FK.adminUserId,
  );
  assert.equal(requisition.expectedReturnDate, '2026-12-20');
});

test('findOne(): the API response includes expectedReturnDate', { skip: SKIP }, async () => {
  const item = await createStockedItem();
  const { requisition } = await service.createRequisition(
    { lines: [{ partId: item.id, quantity: 1 }], expectedReturnDate: '2026-12-21' } as never,
    FK.adminUserId,
  );
  const found = await service.findOne(requisition.id);
  assert.equal(found.expectedReturnDate, '2026-12-21');
  assert.ok('expectedReturnDate' in found);
});

test('findAll(): the API response includes expectedReturnDate for every requisition', { skip: SKIP }, async () => {
  const item = await createStockedItem();
  await service.createRequisition(
    { lines: [{ partId: item.id, quantity: 1 }], expectedReturnDate: '2026-12-22' } as never,
    FK.adminUserId,
  );
  const all = await service.findAll();
  assert.ok(all.every((r) => 'expectedReturnDate' in r));
});

test('updateRequisition(): sets expectedReturnDate on an existing requisition that was created without one', { skip: SKIP }, async () => {
  const item = await createStockedItem();
  const { requisition } = await service.createRequisition(
    { lines: [{ partId: item.id, quantity: 1 }] } as never,
    FK.adminUserId,
  );
  assert.equal(requisition.expectedReturnDate, null);

  const updated = await service.updateRequisition(requisition.id, { expectedReturnDate: '2026-12-25' } as never, FK.adminUserId);
  assert.equal(updated.expectedReturnDate, '2026-12-25');

  const reFetched = await service.findOne(requisition.id);
  assert.equal(reFetched.expectedReturnDate, '2026-12-25');
});

test('updateRequisition(): can change an already-set expectedReturnDate to a different date', { skip: SKIP }, async () => {
  const item = await createStockedItem();
  const { requisition } = await service.createRequisition(
    { lines: [{ partId: item.id, quantity: 1 }], expectedReturnDate: '2026-12-01' } as never,
    FK.adminUserId,
  );
  const updated = await service.updateRequisition(requisition.id, { expectedReturnDate: '2026-12-31' } as never, FK.adminUserId);
  assert.equal(updated.expectedReturnDate, '2026-12-31');
});

test('updateRequisition(): an empty update (field omitted) leaves the existing value untouched', { skip: SKIP }, async () => {
  const item = await createStockedItem();
  const { requisition } = await service.createRequisition(
    { lines: [{ partId: item.id, quantity: 1 }], expectedReturnDate: '2026-12-05' } as never,
    FK.adminUserId,
  );
  const updated = await service.updateRequisition(requisition.id, {} as never, FK.adminUserId);
  assert.equal(updated.expectedReturnDate, '2026-12-05');
});

test('updateRequisition(): does not affect lines, quantity, or status', { skip: SKIP }, async () => {
  const item = await createStockedItem();
  const { requisition, lines } = await service.createRequisition(
    { lines: [{ partId: item.id, quantity: 3 }] } as never,
    FK.adminUserId,
  );
  await service.updateRequisition(requisition.id, { expectedReturnDate: '2026-12-10' } as never, FK.adminUserId);
  const found = await service.findOne(requisition.id);
  assert.equal(found.status, 'pending');
  assert.equal(found.lines.length, 1);
  assert.equal(found.lines[0].id, lines[0].id);
  assert.equal(found.lines[0].quantity, '3.000');
});
