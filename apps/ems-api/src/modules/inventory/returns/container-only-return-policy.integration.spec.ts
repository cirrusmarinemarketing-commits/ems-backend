import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { InventoryItemService } from '../items/items.service';
import { InventoryItem, ReturnPolicy } from '../items/entities/inventory-item.entity';
import { RequisitionsService } from '../requisitions/requisitions.service';
import { Requisition } from '../requisitions/entities/requisition.entity';
import { RequisitionLine } from '../requisitions/entities/requisition-line.entity';
import { ReturnsService } from './returns.service';
import { Return } from './entities/return.entity';
import { ReturnLine, ReturnLineCondition } from './entities/return-line.entity';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';

// claude_prompt.txt ("Implementation Task -- Add `container_only`
// Inventory Return Policy"), Section 7: exercises the real
// InventoryItemService/RequisitionsService/ReturnsService classes (not
// mocks) end-to-end -- create item -> create requisition (FIFO-reserves
// via the existing trg_requisition_lines_reserve trigger) -> approve
// requisition (posts the issue via requisitions_on_status_change) ->
// create return -> approve return (the trigger this task's own
// 1796191000000-ContainerOnlyReturnTrigger.ts migration changes) --
// against a real scratch database, same established pattern as every
// other *.integration.spec.ts in this codebase. Skips entirely (no
// connection attempted) unless DB_DATABASE is explicitly set to a
// non-cirrus_db scratch database -- this task's own Section 9 boundary
// ("Do not connect to or modify the live database... do not read,
// print, copy, or disclose .env files, credentials, secrets, or
// tokens") means this round supplies no DB_* environment itself, so this
// file was authored and type-checked but NOT executed against a real
// database this round -- see the implementation report for the full
// NOT-TESTED disclosure.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let itemService: InventoryItemService;
let requisitionsService: RequisitionsService;
let returnsService: ReturnsService;

// Same real seeded FK targets as items-activation-reorder-point.integration.spec.ts
// (confirmed present in schema_dump_55(with_data)_backup.sql) -- reused
// only as valid foreign keys for the fresh items/requisitions/returns
// this file creates.
const FK = {
  brandId: '5741b013-e4df-4a08-89e9-5e11c2d6351b',
  categoryId: '2271a7d1-9bb1-414b-88eb-d548ac5c2406',
  unitId: '483ad8ca-8be1-49dd-87a0-078063f575d8',
  companyId: '053fedf9-3d0d-49aa-b1aa-f7940edf16ca',
  adminUserId: '0a014319-191c-47cf-97a5-a1a173c201b7',
};

function uniquePartCode(): string {
  return 'V232X' + randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase();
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
    entities: [InventoryItem, Requisition, RequisitionLine, Return, ReturnLine],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
  itemService = new InventoryItemService(dataSource.getRepository(InventoryItem), dataSource);
  const requestExpiryService = new RequestExpiryService(dataSource);
  requisitionsService = new RequisitionsService(dataSource, requestExpiryService);
  returnsService = new ReturnsService(dataSource, requestExpiryService);
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

async function createItem(returnPolicy: ReturnPolicy) {
  return itemService.create({
    description: 'v232-impl container_only test item',
    partCode: uniquePartCode(),
    brandId: FK.brandId,
    categoryId: FK.categoryId,
    unitId: FK.unitId,
    companyId: FK.companyId,
    unitPrice: 10,
    returnPolicy,
    createdBy: FK.adminUserId,
  } as never);
}

async function stockUp(partId: string, quantity: number): Promise<void> {
  const [lotRow] = await dataSource.query(
    `INSERT INTO inventory.lots (received_by, po_number) VALUES ($1, 'V232X-TEST') RETURNING id`,
    [FK.adminUserId],
  );
  await dataSource.query(
    `INSERT INTO inventory.lot_lines (lot_id, part_id, quantity, cost_per_unit, selling_price_snapshot) VALUES ($1, $2, $3, 1, 1)`,
    [lotRow.id, partId, quantity],
  );
}

// Issues `quantity` of a fresh item under the given policy to FK.adminUserId
// (requisition created and approved) and returns the resulting
// requisitionLineId plus the item itself, ready for a return to be
// submitted against.
async function issueItem(returnPolicy: ReturnPolicy, quantity: number) {
  const item = await createItem(returnPolicy);
  await stockUp(item.id, quantity + 100); // ample stock, never the binding constraint in these tests
  const { requisition, lines } = (await requisitionsService.createRequisition(
    { lines: [{ partId: item.id, quantity }] } as never,
    FK.adminUserId,
  ))!;
  await requisitionsService.approveRequisition(requisition.id, FK.adminUserId);
  return { item, requisitionLineId: lines[0].id };
}

async function submitAndApproveReturn(requisitionLineId: string, quantity: number, condition?: ReturnLineCondition, remark?: string) {
  const created = (await returnsService.createReturn(
    { lines: [{ requisitionLineId, quantity, condition, remark }] } as never,
    FK.adminUserId,
  ))!;
  return returnsService.approveReturn(created.return.id, FK.adminUserId);
}

async function stockLedgerCount(partId: string): Promise<number> {
  const [{ count }] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.stock_ledger WHERE part_id = $1`, [partId]);
  return Number(count);
}

async function damagedItemsCount(partId: string): Promise<number> {
  const [{ count }] = await dataSource.query(`SELECT COUNT(*)::text AS count FROM inventory.damaged_items WHERE part_id = $1`, [partId]);
  return Number(count);
}

// --- container_only ---

test('container_only: full outstanding quantity in one Return Request is accepted', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  const approved = await submitAndApproveReturn(requisitionLineId, 25, ReturnLineCondition.GOOD);
  assert.equal(approved.status, 'approved');
});

test('container_only: a quantity smaller than the outstanding issued quantity is rejected', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  await assert.rejects(
    () => submitAndApproveReturn(requisitionLineId, 10, ReturnLineCondition.GOOD),
    (err: { status?: number; message?: string }) => {
      assert.equal(err.status, 400);
      assert.match(err.message ?? '', /container return obligation must be discharged in full/);
      return true;
    },
  );
});

test('container_only: a quantity greater than the outstanding quantity is rejected', { skip: SKIP }, async () => {
  const item = await createItem(ReturnPolicy.CONTAINER_ONLY);
  await stockUp(item.id, 1000);
  // Issue 25, but submit a return of 30 against the same requisition line --
  // the DTO's own quantity validator only enforces > 0, so the over-quantity
  // case is rejected here, at approval time, by the trigger itself.
  const { requisition, lines } = (await requisitionsService.createRequisition(
    { lines: [{ partId: item.id, quantity: 25 }] } as never,
    FK.adminUserId,
  ))!;
  await requisitionsService.approveRequisition(requisition.id, FK.adminUserId);
  await assert.rejects(
    () => submitAndApproveReturn(lines[0].id, 30, ReturnLineCondition.GOOD),
    (err: { status?: number; message?: string }) => {
      assert.equal(err.status, 400);
      assert.match(err.message ?? '', /container return obligation must be discharged in full/);
      return true;
    },
  );
});

test('container_only: an approved request discharges the outstanding return obligation (dashboard outstanding-quantity query clears to zero)', { skip: SKIP }, async () => {
  const { item, requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  await submitAndApproveReturn(requisitionLineId, 25, ReturnLineCondition.GOOD);

  const rows: { outstandingQuantity: string }[] = await dataSource.query(
    `
    SELECT (rl.quantity - COALESCE(ret_sum.returned, 0))::text AS "outstandingQuantity"
    FROM inventory.requisition_lines rl
    JOIN inventory.requisitions r ON r.id = rl.requisition_id AND r.status = 'approved'
    JOIN inventory.items i ON i.id = rl.part_id AND i.return_policy <> 'none'
    LEFT JOIN (
      SELECT rtl.requisition_line_id, SUM(rtl.quantity) AS returned
      FROM inventory.return_lines rtl
      JOIN inventory.returns rt ON rt.id = rtl.return_id AND rt.status = 'approved'
      GROUP BY rtl.requisition_line_id
    ) ret_sum ON ret_sum.requisition_line_id = rl.id
    WHERE rl.id = $1
    `,
    [requisitionLineId],
  );
  assert.equal(rows.length, 1);
  assert.equal(Number(rows[0].outstandingQuantity), 0, 'fully discharged -- excluded from the ">0" outstanding filter, confirming the dashboard clears it');
  assert.ok(item.id);
});

test('container_only: condition = good produces no material stock credit', { skip: SKIP }, async () => {
  const { item, requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  const before = await stockLedgerCount(item.id);
  await submitAndApproveReturn(requisitionLineId, 25, ReturnLineCondition.GOOD);
  const after = await stockLedgerCount(item.id);
  assert.equal(after, before, 'no new stock_ledger row for a container_only return, regardless of condition');
});

test('container_only: condition = damaged produces no quarantine record', { skip: SKIP }, async () => {
  const { item, requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  const before = await damagedItemsCount(item.id);
  await submitAndApproveReturn(requisitionLineId, 25, ReturnLineCondition.DAMAGED, 'container test damaged remark');
  const after = await damagedItemsCount(item.id);
  assert.equal(after, before, 'no new damaged_items row for a container_only return, even when condition = damaged');
});

test('container_only: condition = lost produces no material stock movement', { skip: SKIP }, async () => {
  const { item, requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  const ledgerBefore = await stockLedgerCount(item.id);
  const damagedBefore = await damagedItemsCount(item.id);
  await submitAndApproveReturn(requisitionLineId, 25, ReturnLineCondition.LOST);
  assert.equal(await stockLedgerCount(item.id), ledgerBefore);
  assert.equal(await damagedItemsCount(item.id), damagedBefore);
});

test('container_only: no material stock ledger movement is created for any condition (combined check across good/damaged/lost)', { skip: SKIP }, async () => {
  for (const condition of [ReturnLineCondition.GOOD, ReturnLineCondition.DAMAGED, ReturnLineCondition.LOST]) {
    const { item, requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
    const before = await stockLedgerCount(item.id);
    await submitAndApproveReturn(requisitionLineId, 25, condition, condition === ReturnLineCondition.DAMAGED ? 'remark' : undefined);
    assert.equal(await stockLedgerCount(item.id), before, `condition=${condition} must not post a stock_ledger row`);
  }
});

test('container_only: a second request cannot be used to complete an obligation already discharged', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.CONTAINER_ONLY, 25);
  await submitAndApproveReturn(requisitionLineId, 25, ReturnLineCondition.GOOD);
  await assert.rejects(
    () => submitAndApproveReturn(requisitionLineId, 25, ReturnLineCondition.GOOD),
    (err: { status?: number; message?: string }) => {
      assert.equal(err.status, 400);
      assert.match(err.message ?? '', /container return obligation must be discharged in full/);
      return true;
    },
  );
});

// --- Regression: full, partial, none retain their existing behavior ---

test('regression (full): full-return validation and stock-credit behavior unchanged', { skip: SKIP }, async () => {
  const { item, requisitionLineId } = await issueItem(ReturnPolicy.FULL, 25);
  const before = await stockLedgerCount(item.id);
  await assert.rejects(
    () => submitAndApproveReturn(requisitionLineId, 10, ReturnLineCondition.GOOD),
    (err: { status?: number; message?: string }) => {
      assert.equal(err.status, 400);
      assert.match(err.message ?? '', /must be returned in full, in one request/);
      return true;
    },
  );
  const approved = await submitAndApproveReturn(requisitionLineId, 25, ReturnLineCondition.GOOD);
  assert.equal(approved.status, 'approved');
  assert.equal(await stockLedgerCount(item.id), before + 1, 'a good-condition full return still credits stock, exactly as before this feature');
});

test('regression (partial): cumulative partial-return behavior unchanged', { skip: SKIP }, async () => {
  const { item, requisitionLineId } = await issueItem(ReturnPolicy.PARTIAL, 25);
  // Baseline already includes the stockUp() lot_lines insert's own
  // automatic 'receipt' stock_ledger row plus the requisition approval's
  // 'requisition' issue row -- captured here, before either return, so
  // the assertion below is a delta (same convention every other test in
  // this file uses), not an absolute count that would wrongly assume a
  // fixture-free part starts at 0 ledger rows.
  const before = await stockLedgerCount(item.id);
  await submitAndApproveReturn(requisitionLineId, 10, ReturnLineCondition.GOOD);
  await submitAndApproveReturn(requisitionLineId, 10, ReturnLineCondition.GOOD);
  assert.equal(await stockLedgerCount(item.id), before + 2, 'two separate partial good-condition returns still each credit stock independently');
  await assert.rejects(
    () => submitAndApproveReturn(requisitionLineId, 10, ReturnLineCondition.GOOD),
    (err: { status?: number; message?: string }) => {
      assert.equal(err.status, 400);
      assert.match(err.message ?? '', /would exceed the quantity originally issued/);
      return true;
    },
  );
});

test('regression (none): returns remain prohibited', { skip: SKIP }, async () => {
  const { requisitionLineId } = await issueItem(ReturnPolicy.NONE, 25);
  await assert.rejects(
    () => submitAndApproveReturn(requisitionLineId, 25, ReturnLineCondition.GOOD),
    (err: { status?: number; message?: string }) => {
      assert.equal(err.status, 400);
      assert.match(err.message ?? '', /return policy does not allow returns/);
      return true;
    },
  );
});
