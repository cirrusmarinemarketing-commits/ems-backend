import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 3: "Monthly, minimum" -- read here as "queryable
// by month, at minimum showing these five things," not that every one of
// the five is itself a monthly figure. Three are genuinely month-scoped
// (sales/requisitions/receiving -- "this month's activity"); two are
// current-state snapshots that a month filter wouldn't make sense for:
// "items issued but not yet returned" is about what's outstanding right
// now, and "balance per part, net of reserved" is a live balance, not a
// historical monthly figure. Stated here as a decision, not a guess.
//
// "Only approved documents count toward sales, requisition and return
// figures" -- scoped by each document's own reviewed_at (when it became
// real), not created_at. Receiving has no approval step at all (Round 1:
// "Receiving needs no approval"), so lots are counted by received_at
// instead.
//
// claude_prompt.txt (Task 4): "reading ... the dashboard. Call it before
// any operation whose result depends on it" -- called first, below.
export type DashboardMonthly = {
  month: string;
  totalSales: string;
  salesByCustomer: { customerName: string; total: string }[];
  requisitionsByRequester: { requestedBy: string; requestedByName: string | null; count: number; value: string }[];
  itemsIssuedNotReturned: {
    requisitionLineId: string;
    partId: string;
    description: string;
    issuedQuantity: string;
    returnedQuantity: string;
    outstandingQuantity: string;
  }[];
  receivingCount: number;
  partBalances: { partId: string; description: string; stockCode: string; balance: string; reserved: string; available: string }[];
};

@Injectable()
export class DashboardService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly requestExpiryService: RequestExpiryService,
  ) {}

  async getMonthly(month?: string): Promise<DashboardMonthly> {
    await this.requestExpiryService.expireStaleRequests();

    const targetMonth = month ?? new Date().toISOString().slice(0, 7);

    const salesByCustomerRows: { customerName: string; total: string }[] = await this.dataSource.query(
      `
      SELECT s.customer_name AS "customerName", COALESCE(SUM(sl.line_total), 0)::text AS total
      FROM inventory.sales s
      JOIN inventory.sale_lines sl ON sl.sale_id = s.id
      WHERE s.status = 'approved' AND to_char(s.reviewed_at, 'YYYY-MM') = $1
      GROUP BY s.customer_name
      ORDER BY s.customer_name
      `,
      [targetMonth],
    );
    const totalSales = salesByCustomerRows
      .reduce((sum, row) => sum + Number(row.total), 0)
      .toFixed(2);

    // claude_prompt.txt ("Round 7"), Task 7: "Do the same for the
    // requester label in the dashboard" -- requestedByName joined
    // read-only from core.users, alongside the existing raw requestedBy
    // id (not replacing it).
    const requisitionsByRequester: { requestedBy: string; requestedByName: string | null; count: string; value: string }[] = await this.dataSource.query(
      `
      SELECT r.requested_by AS "requestedBy", u.name AS "requestedByName",
        COUNT(DISTINCT r.id)::text AS count,
        COALESCE(SUM(rl.quantity * rl.unit_price_snapshot), 0)::text AS value
      FROM inventory.requisitions r
      JOIN inventory.requisition_lines rl ON rl.requisition_id = r.id
      LEFT JOIN core.users u ON u.id = r.requested_by
      WHERE r.status = 'approved' AND to_char(r.reviewed_at, 'YYYY-MM') = $1
      GROUP BY r.requested_by, u.name
      ORDER BY r.requested_by
      `,
      [targetMonth],
    );

    const itemsIssuedNotReturned: DashboardMonthly['itemsIssuedNotReturned'] = await this.dataSource.query(`
      SELECT
        rl.id AS "requisitionLineId", rl.part_id AS "partId", i.description,
        rl.quantity::text AS "issuedQuantity",
        COALESCE(ret_sum.returned, 0)::text AS "returnedQuantity",
        (rl.quantity - COALESCE(ret_sum.returned, 0))::text AS "outstandingQuantity"
      FROM inventory.requisition_lines rl
      JOIN inventory.requisitions r ON r.id = rl.requisition_id AND r.status = 'approved'
      JOIN inventory.items i ON i.id = rl.part_id AND i.return_policy <> 'none'
      LEFT JOIN (
        SELECT rtl.requisition_line_id, SUM(rtl.quantity) AS returned
        FROM inventory.return_lines rtl
        JOIN inventory.returns rt ON rt.id = rtl.return_id AND rt.status = 'approved'
        GROUP BY rtl.requisition_line_id
      ) ret_sum ON ret_sum.requisition_line_id = rl.id
      WHERE (rl.quantity - COALESCE(ret_sum.returned, 0)) > 0
      ORDER BY rl.created_at ASC
    `);

    const [{ count: receivingCount }]: { count: string }[] = await this.dataSource.query(
      `SELECT COUNT(*)::text AS count FROM inventory.lots WHERE to_char(received_at, 'YYYY-MM') = $1`,
      [targetMonth],
    );

    const partBalances: DashboardMonthly['partBalances'] = await this.dataSource.query(`
      SELECT
        i.id AS "partId", i.description, i.stock_code AS "stockCode",
        COALESCE(b.balance, 0)::text AS balance,
        COALESCE(b.reserved, 0)::text AS reserved,
        COALESCE(b.available, 0)::text AS available
      FROM inventory.items i
      LEFT JOIN inventory.part_balances_available b ON b.part_id = i.id
      ORDER BY i.description
    `);

    return {
      month: targetMonth,
      totalSales,
      salesByCustomer: salesByCustomerRows,
      requisitionsByRequester: requisitionsByRequester.map((r) => ({ ...r, count: Number(r.count) })),
      itemsIssuedNotReturned,
      receivingCount: Number(receivingCount),
      partBalances,
    };
  }
}
