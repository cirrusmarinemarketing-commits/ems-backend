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
  requisitionsByRequester: { requestedBy: string; requestedByName: string | null; requestedByNickname: string | null; count: number; value: string }[];
  itemsIssuedNotReturned: {
    requisitionLineId: string;
    partId: string;
    description: string;
    issuedQuantity: string;
    returnedQuantity: string;
    pendingReturnQuantity: string;
    outstandingQuantity: string;
  }[];
  receivingCount: number;
  partBalances: { partId: string; description: string; stockCode: string; balance: string; reserved: string; available: string }[];
  lowStockItems: { partId: string; description: string; stockCode: string; available: string; reorderPoint: string }[];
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
    const requisitionsByRequester: { requestedBy: string; requestedByName: string | null; requestedByNickname: string | null; count: string; value: string }[] = await this.dataSource.query(
      `
      SELECT r.requested_by AS "requestedBy", u.name AS "requestedByName",
        p.nickname AS "requestedByNickname",
        COUNT(DISTINCT r.id)::text AS count,
        COALESCE(SUM(rl.quantity * rl.unit_price_snapshot), 0)::text AS value
      FROM inventory.requisitions r
      JOIN inventory.requisition_lines rl ON rl.requisition_id = r.id
      LEFT JOIN core.users u ON u.id = r.requested_by
      LEFT JOIN core.user_profiles p ON p.user_id = u.id
      WHERE r.status = 'approved' AND to_char(r.reviewed_at, 'YYYY-MM') = $1
      GROUP BY r.requested_by, u.name, p.nickname
      ORDER BY r.requested_by
      `,
      [targetMonth],
    );

    // claude_prompt.txt ("Implement Container-Only Return Policy
    // Changes") §3: for container_only, once any approved return exists
    // for a requisition line, the return obligation is fully settled --
    // outstandingQuantity must read 0 even when the real returnedQuantity
    // is less than issuedQuantity (a partial return). `ret_sum.returned
    // IS NOT NULL` is exactly "at least one approved return_lines row
    // references this requisition line" (the subquery only aggregates
    // rows already joined to an approved return), which is also the
    // trigger's own "has this container obligation already been settled"
    // condition (inventory.returns_on_status_change's `v_already_returned
    // > 0` check) -- so this CASE and the trigger's own guard always
    // agree, with no new column needed. returnedQuantity itself is left
    // as the real, unmodified sum -- never forced to equal issuedQuantity
    // -- so the two figures can legitimately differ for a settled
    // container_only line (20 returned / 0 outstanding on a 25 issued
    // line), which is the point of this change, not a bug. 'none',
    // 'full', and 'partial' items are unaffected -- the CASE's ELSE arm
    // is the exact pre-existing expression.
    //
    // claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: Return Workflow
    // Implementation"), Section 5: "issuedQuantity" is now the actual
    // issued quantity derived from the immutable stock_ledger (SUM of
    // this line's negative requisition-issue rows), not the requested
    // rl.quantity -- requested and actually-issued can differ (e.g. a
    // line only partially fulfilled before approval, or adjusted stock);
    // presenting the requested amount as "issued" was the exact gap the
    // Phase 2 audit flagged. A new pendingReturnQuantity column exposes
    // unexpired pending Return reservations separately, rather than
    // folding them into outstandingQuantity -- outstandingQuantity's own
    // definition (issued minus approved-returned, container_only settled
    // exception aside) is otherwise unchanged.
    const itemsIssuedNotReturned: DashboardMonthly['itemsIssuedNotReturned'] = await this.dataSource.query(`
      SELECT
        rl.id AS "requisitionLineId", rl.part_id AS "partId", i.description,
        COALESCE(issued_sum.issued, 0)::text AS "issuedQuantity",
        COALESCE(ret_sum.returned, 0)::text AS "returnedQuantity",
        COALESCE(pending_sum.pending, 0)::text AS "pendingReturnQuantity",
        (CASE
          WHEN i.return_policy = 'container_only' AND ret_sum.returned IS NOT NULL THEN 0
          ELSE COALESCE(issued_sum.issued, 0) - COALESCE(ret_sum.returned, 0)
        END)::text AS "outstandingQuantity"
      FROM inventory.requisition_lines rl
      JOIN inventory.requisitions r ON r.id = rl.requisition_id AND r.status = 'approved'
      JOIN inventory.items i ON i.id = rl.part_id AND i.return_policy <> 'none'
      LEFT JOIN (
        SELECT source_document_line_id AS requisition_line_id, SUM(-quantity) AS issued
        FROM inventory.stock_ledger
        WHERE source_document_type = 'requisition' AND movement_type = 'requisition'
        GROUP BY source_document_line_id
      ) issued_sum ON issued_sum.requisition_line_id = rl.id
      LEFT JOIN (
        SELECT rtl.requisition_line_id, SUM(rtl.quantity) AS returned
        FROM inventory.return_lines rtl
        JOIN inventory.returns rt ON rt.id = rtl.return_id AND rt.status = 'approved'
        GROUP BY rtl.requisition_line_id
      ) ret_sum ON ret_sum.requisition_line_id = rl.id
      LEFT JOIN (
        SELECT rtl.requisition_line_id, SUM(rtl.quantity) AS pending
        FROM inventory.return_lines rtl
        JOIN inventory.returns rt ON rt.id = rtl.return_id AND rt.status = 'pending' AND rt.expires_at > now()
        GROUP BY rtl.requisition_line_id
      ) pending_sum ON pending_sum.requisition_line_id = rl.id
      WHERE (CASE
        WHEN i.return_policy = 'container_only' AND ret_sum.returned IS NOT NULL THEN 0
        ELSE COALESCE(issued_sum.issued, 0) - COALESCE(ret_sum.returned, 0)
      END) > 0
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

    const lowStockItems = await this.getLowStockItems();

    return {
      month: targetMonth,
      totalSales,
      salesByCustomer: salesByCustomerRows,
      requisitionsByRequester: requisitionsByRequester.map((r) => ({ ...r, count: Number(r.count) })),
      itemsIssuedNotReturned,
      receivingCount: Number(receivingCount),
      partBalances,
      lowStockItems,
    };
  }

  // claude_prompt.txt ("v231 -- Inventory Item Activation and Reorder
  // Point Implementation"): the first backend low-stock calculation in
  // this codebase -- confirmed by searching the entire backend AND the
  // Warehouse frontend for any existing "low stock"/hardcoded-5 logic
  // before writing this; none exists anywhere, so there was nothing to
  // "replace" in the literal sense, only to build for the first time,
  // using reorderPoint from the start rather than a hardcoded literal.
  // A current-state snapshot, same reasoning as partBalances above
  // (not month-scoped -- "low stock" is about right now, not a
  // historical month). `i.is_active = true` excludes inactive items
  // from ever appearing here -- "inactive items must not generate new
  // low-stock alerts." `<=`, not `<`, matches this task's own explicit
  // "available-stock quantity is less than or equal to its
  // reorderPoint" -- a reorder point of exactly 0 still participates
  // correctly in the same comparison (available <= 0 is only true when
  // available is itself 0 or negative, not a special case). Available
  // stock itself (COALESCE(b.available, 0), already net of active
  // reservations via part_balances_available) is completely unchanged
  // -- "do not change the meaning of available stock as part of this
  // task."
  //
  // claude_prompt.txt ("v235 -- Low-Stock Email Alerts Implementation"):
  // extracted out of getMonthly() into its own public method, byte-for-
  // byte the same query, so LowStockAlertsService can reuse this exact
  // calculation ("Use the existing query... Do not independently
  // redefine the low-stock calculation") instead of duplicating it.
  // getMonthly() itself now calls this method rather than inlining the
  // query -- no behavioral change to the dashboard response.
  async getLowStockItems(): Promise<DashboardMonthly['lowStockItems']> {
    return this.dataSource.query(`
      SELECT
        i.id AS "partId", i.description, i.stock_code AS "stockCode",
        COALESCE(b.available, 0)::text AS available,
        i.reorder_point::text AS "reorderPoint"
      FROM inventory.items i
      LEFT JOIN inventory.part_balances_available b ON b.part_id = i.id
      WHERE i.is_active = true AND COALESCE(b.available, 0) <= i.reorder_point
      ORDER BY i.description
    `);
  }
}
