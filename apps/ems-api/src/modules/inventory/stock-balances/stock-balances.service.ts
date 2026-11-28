import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: inventory.stock_balances (the old per item/
// warehouse/lot table) no longer exists -- rewritten as a read-only API
// over the Round 1 views (1788537000000-InventoryRedesignStockLedger,
// 1788538000000-InventoryRedesignRequests): part_balances (gross, per
// part), part_balances_available (gross/reserved/available, per part),
// part_lot_balances (per part+lot, for FIFO visibility). Raw SQL, not a
// TypeORM entity/repository -- these are plain views with no primary key
// of their own (balance per part/lot is the identity), same pattern
// items.service.ts already uses for its own read model.
export type PartBalance = {
  partId: string;
  description: string;
  stockCode: string;
  balance: string;
  reserved: string;
  available: string;
};

export type PartLotBalance = {
  lotId: string;
  lotNo: string;
  receivedAt: Date;
  balance: string;
};

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 4: "reading ... balances ... Call it before any
// operation whose result depends on it." Balance itself is always
// correct regardless (it's a live sum of the ledger, which expiry never
// touches) -- this is specifically so `reserved`/`available` reflect any
// stale reservation that should already have been released.
@Injectable()
export class StockBalancesService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly requestExpiryService: RequestExpiryService,
  ) {}

  async findAll(): Promise<PartBalance[]> {
    await this.requestExpiryService.expireStaleRequests();
    return this.dataSource.query(`
      SELECT
        i.id AS "partId", i.description, i.stock_code AS "stockCode",
        COALESCE(b.balance, 0)::text AS balance,
        COALESCE(b.reserved, 0)::text AS reserved,
        COALESCE(b.available, 0)::text AS available
      FROM inventory.items i
      LEFT JOIN inventory.part_balances_available b ON b.part_id = i.id
      ORDER BY i.description
    `);
  }

  async findOne(partId: string): Promise<PartBalance & { lots: PartLotBalance[] }> {
    await this.requestExpiryService.expireStaleRequests();
    const rows: PartBalance[] = await this.dataSource.query(
      `
      SELECT
        i.id AS "partId", i.description, i.stock_code AS "stockCode",
        COALESCE(b.balance, 0)::text AS balance,
        COALESCE(b.reserved, 0)::text AS reserved,
        COALESCE(b.available, 0)::text AS available
      FROM inventory.items i
      LEFT JOIN inventory.part_balances_available b ON b.part_id = i.id
      WHERE i.id = $1
      `,
      [partId],
    );
    if (rows.length === 0) throw new NotFoundException(`Part ${partId} not found`);

    const lots: PartLotBalance[] = await this.dataSource.query(
      `
      SELECT l.id AS "lotId", l.lot_no AS "lotNo", l.received_at AS "receivedAt", lb.balance::text AS balance
      FROM inventory.part_lot_balances lb
      JOIN inventory.lots l ON l.id = lb.lot_id
      WHERE lb.part_id = $1
      ORDER BY l.received_at ASC
      `,
      [partId],
    );

    return { ...rows[0], lots };
  }
}
