import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  buildCostProfitReport,
  buildMonthlyCostProfitReport,
  bangkokCurrentMonth,
  shiftMonthKey,
  MONTH_PATTERN,
  type CostProfitReport,
  type MonthlyCostProfitReport,
  type QuotationStatusFilter,
  type RawGroup,
  type RawLine,
  type RawQuotation,
} from './cost-profit-calculator';

// claude_prompt.txt ("Cost & Profit report: list quotations of every
// status, count only accepted ones in all totals"): widened to the real,
// full `sales.quotation_status` enum (draft, sent, accepted, rejected,
// expired -- read from the live DB catalog, no other value exists). The
// `statuses` query parameter and its validation/default behavior are
// otherwise unchanged -- any caller (the report page, the dashboard via
// its own separate endpoint, or anything else) can still ask for a
// narrower subset; default (no `statuses` param at all) stays
// `['accepted']`.
const ALLOWED_STATUSES: QuotationStatusFilter[] = ['draft', 'sent', 'accepted', 'rejected', 'expired'];

type QuotationRow = {
  id: string;
  number: string;
  status: string;
  project_id: string | null;
  client_id: string | null;
  issue_date: string;
  sent_at: Date | null;
  accepted_at: Date | null;
  work_status: string | null;
  // claude_prompt.txt (this round, "revenue = stored total due"): nullable
  // -- `sales.quotations.discount_amount` has no NOT NULL constraint
  // (confirmed in schema_dump_25.sql, unchanged from schema_dump_24.sql).
  discount_amount: number | null;
  // claude_prompt.txt ("show the discount percentage..."): `sales.
  // quotations.discount_value` -- "only stores how many percent were
  // discounted... read it as is". Optional (not `| null` alone) because
  // only getCostProfitReport()'s own query selects it -- the monthly
  // endpoint's query is explicitly not touched, so rows coming from it
  // never have this column at all; rawQuotationsFromRows() coalesces the
  // missing/null cases to the same `null` either way.
  discount_value?: number | null;
  ctl_total: number;
  // claude_prompt.txt (this round): `sales.quotations.total` -- the exact
  // column `QuotationView.tsx`'s `totalDue = Number(quotation.total || 0)`
  // reads as "Total Due" (confirmed by reading that file). Also nullable in
  // schema 25 (no NOT NULL constraint, unchanged from schema 24).
  total_due: number | null;
  // claude_prompt.txt ("shipping price rule B"): used only to detect which
  // pricing rule this quotation was saved under -- see detectShippingRule().
  shipping_total: number;
  // claude_prompt.txt ("Cost & Profit report display improvements"): used
  // only to compute each quotation's discount.percentOfPartsSubtotal.
  parts_subtotal: number;
  // claude_prompt.txt ("Cost & Profit report: export one quotation as
  // PDF"), rule 3: new read-only field -- `sales.quotations.description`.
  // Optional, same pattern as discount_value above: only getCostProfitReport
  // ()'s own query selects it, the monthly endpoint's query is untouched.
  description?: string | null;
  // claude_prompt.txt ("Cost & Profit PDF: header date = the quotation's
  // updated date"): new read-only field -- `sales.quotations.updated_at`
  // (timestamptz, NOT NULL). Optional here for the same reason as
  // discount_value/description above: only getCostProfitReport()'s own
  // query selects it, the monthly endpoint's query is untouched.
  updated_at?: Date;
  project_name: string | null;
  project_client_name: string | null;
  client_name: string | null;
};

type LineRow = {
  quotation_id: string;
  line_type: string;
  description: string;
  quantity: number;
  unit_price: number;
  unit: string | null;
  unit_cost: number | null;
  unit_cost_foreign: number | null;
  markup_percent: number | null;
  price_includes_vat: boolean;
  external_group_id: string | null;
  sort_order: number;
  // claude_prompt.txt ("Cost & Profit report — shipping/import tax as
  // reference rows"): joined from sales.quotation_external_parts via this
  // line's external_part_id -- null for every line that isn't an external
  // part, or whose part never had this column populated.
  import_tax_amount: number | null;
  // Same join: the part's own stored import tax rate (%)
  import_tax_percent: number | null;
};

type GroupRow = {
  id: string;
  quotation_id: string;
  source_name: string;
  source_type: string;
  country: string;
  currency: string;
  exchange_rate: number;
  actual_exchange_rate: number | null;
  buffer_percent: number | null;
  exchange_rate_date: string | null;
  shipping_cost: number;
  shipping_cost_fc: number | null;
  transfer_fee: number | null;
  import_tax: number;
  import_tax_percent: number | null;
  contains_stock_items: boolean;
  sort_order: number;
};

type PartRow = {
  group_id: string;
  qty: number;
  unit_weight: number;
  has_stock_portion: boolean;
  stock_qty: number;
};

@Injectable()
export class CostProfitService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  resolveMonth(monthParam: string | undefined): string {
    if (monthParam === undefined) return bangkokCurrentMonth();
    if (!MONTH_PATTERN.test(monthParam)) {
      throw new BadRequestException(`Invalid month "${monthParam}" -- expected format YYYY-MM.`);
    }
    return monthParam;
  }

  resolveStatuses(statusesParam: string | undefined): QuotationStatusFilter[] {
    if (statusesParam === undefined) return ['accepted'];
    const parts = statusesParam
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length > 0);
    if (parts.length === 0) return ['accepted'];

    const invalid = parts.filter((p) => !ALLOWED_STATUSES.includes(p as QuotationStatusFilter));
    if (invalid.length) {
      throw new BadRequestException(
        `Unknown status "${invalid[0]}" -- supported values: ${ALLOWED_STATUSES.join(', ')}.`,
      );
    }
    return [...new Set(parts)] as QuotationStatusFilter[];
  }

  resolveMonths(monthsParam: string | undefined): number {
    if (monthsParam === undefined) return 7;
    const n = Number(monthsParam);
    if (!Number.isInteger(n) || n < 1) {
      throw new BadRequestException(`Invalid months "${monthsParam}" -- expected a positive integer.`);
    }
    return Math.min(n, 12);
  }

  async getCostProfitReport(monthParam: string | undefined, statusesParam: string | undefined): Promise<CostProfitReport> {
    const month = this.resolveMonth(monthParam);
    const statuses = this.resolveStatuses(statusesParam);

    const quotationRows: QuotationRow[] = await this.dataSource.query(
      `WITH scoped AS (
         SELECT
           q.id, q.number, q.status::text AS status,
           q.project_id, q.client_id, q.issue_date::text AS issue_date,
           q.sent_at, q.accepted_at, q.work_status,
           q.discount_amount::float8 AS discount_amount,
           q.discount_value::float8 AS discount_value,
           q.ctl_total::float8 AS ctl_total,
           q.total::float8 AS total_due,
           q.shipping_total::float8 AS shipping_total,
           q.parts_subtotal::float8 AS parts_subtotal,
           q.description,
           q.updated_at,
           (CASE
              WHEN q.status = 'accepted' AND q.accepted_at IS NOT NULL THEN q.accepted_at AT TIME ZONE 'Asia/Bangkok'
              WHEN q.status = 'sent' AND q.sent_at IS NOT NULL THEN q.sent_at AT TIME ZONE 'Asia/Bangkok'
              ELSE q.issue_date::timestamp
            END) AS status_local_ts
         FROM sales.quotations q
         WHERE q.status = ANY($1::sales.quotation_status[])
       )
       SELECT s.id, s.number, s.status, s.project_id, s.client_id, s.issue_date, s.sent_at, s.accepted_at, s.work_status,
              s.discount_amount, s.discount_value, s.ctl_total, s.total_due, s.shipping_total, s.parts_subtotal,
              s.description, s.updated_at,
              p.name AS project_name, pc.name AS project_client_name, c.name AS client_name
       FROM scoped s
       LEFT JOIN projects.projects p ON p.id = s.project_id
       LEFT JOIN crm.clients c ON c.id = s.client_id
       LEFT JOIN crm.clients pc ON pc.id = p.client_id
       -- Coarse, performance-only pre-filter -- the pure calculator
       -- (cost-profit-calculator.ts) re-derives and re-checks the Bangkok
       -- month from the raw accepted_at/sent_at/issue_date values itself,
       -- so correctness never depends on this SQL expression being exactly
       -- right, only on it not over-excluding (it mirrors the same rule).
       WHERE to_char(s.status_local_ts, 'YYYY-MM') = $2
       ORDER BY s.id`,
      [statuses, month],
    );

    const rawQuotations = await this.rawQuotationsFromRows(quotationRows);
    return buildCostProfitReport(rawQuotations, { month, statuses });
  }

  // claude_prompt.txt ("Dashboard counts Accepted quotations only"): Month
  // here means the quotation's own ISSUE DATE (q.issue_date), never
  // accepted_at/sent_at -- a different rule from getCostProfitReport()
  // above. Status is fixed to accepted only (was accepted+sent), cost basis
  // fixed to quoted -- no toggles, so there's nothing to resolve for either
  // beyond the month/months params.
  async getMonthlyCostProfitReport(monthParam: string | undefined, monthsParam: string | undefined): Promise<MonthlyCostProfitReport> {
    const month = this.resolveMonth(monthParam);
    const months = this.resolveMonths(monthsParam);
    const statuses: QuotationStatusFilter[] = ['accepted'];

    // One extra month before the window start, purely so
    // buildMonthlyCostProfitReport() can compute `previousMonthMargin` for
    // the OLDEST month in the window too (not just the ones after it).
    const windowStart = shiftMonthKey(month, -(months - 1));
    const rangeStart = shiftMonthKey(windowStart, -1);
    const rangeEndExclusive = shiftMonthKey(month, 1);

    const quotationRows: QuotationRow[] = await this.dataSource.query(
      `SELECT q.id, q.number, q.status::text AS status,
              q.project_id, q.client_id, q.issue_date::text AS issue_date,
              q.sent_at, q.accepted_at, q.work_status,
              q.discount_amount::float8 AS discount_amount,
              q.ctl_total::float8 AS ctl_total,
              q.total::float8 AS total_due,
              q.shipping_total::float8 AS shipping_total,
              q.parts_subtotal::float8 AS parts_subtotal,
              p.name AS project_name, pc.name AS project_client_name, c.name AS client_name
       FROM sales.quotations q
       LEFT JOIN projects.projects p ON p.id = q.project_id
       LEFT JOIN crm.clients c ON c.id = q.client_id
       LEFT JOIN crm.clients pc ON pc.id = p.client_id
       WHERE q.status = ANY($1::sales.quotation_status[])
         AND q.issue_date >= $2::date AND q.issue_date < $3::date
       ORDER BY q.id`,
      [statuses, `${rangeStart}-01`, `${rangeEndExclusive}-01`],
    );

    const rawQuotations = await this.rawQuotationsFromRows(quotationRows);
    return buildMonthlyCostProfitReport(rawQuotations, { month, months });
  }

  // claude_prompt.txt (this round): extracted out of getCostProfitReport()
  // unchanged so getMonthlyCostProfitReport() can reuse the exact same
  // lines/groups/parts fetch + RawQuotation mapping against its own,
  // differently-filtered `quotationRows` -- "do not duplicate the formulas".
  private async rawQuotationsFromRows(quotationRows: QuotationRow[]): Promise<RawQuotation[]> {
    if (quotationRows.length === 0) return [];

    const ids = quotationRows.map((r) => r.id);

    const lineRows: LineRow[] = await this.dataSource.query(
      `SELECT ql.quotation_id, ql.line_type::text, ql.description, ql.quantity::float8, ql.unit_price::float8, ql.unit,
              ql.unit_cost::float8, ql.unit_cost_foreign::float8, ql.markup_percent::float8, ql.price_includes_vat,
              ql.external_group_id, ql.sort_order,
              qep.import_tax_amount::float8 AS import_tax_amount,
              qep.import_tax_percent::float8 AS import_tax_percent
       FROM sales.quotation_lines ql
       LEFT JOIN sales.quotation_external_parts qep ON qep.id = ql.external_part_id
       WHERE ql.quotation_id = ANY($1::uuid[])`,
      [ids],
    );

    const groupRows: GroupRow[] = await this.dataSource.query(
      `SELECT id, quotation_id, source_name, source_type::text, country, currency,
              exchange_rate::float8, actual_exchange_rate::float8, buffer_percent::float8,
              exchange_rate_date::text, shipping_cost::float8, shipping_cost_fc::float8,
              transfer_fee::float8, import_tax::float8, import_tax_percent::float8,
              contains_stock_items, sort_order
       FROM sales.quotation_external_groups
       WHERE quotation_id = ANY($1::uuid[])`,
      [ids],
    );

    const groupIds = groupRows.map((g) => g.id);
    const partRows: PartRow[] = groupIds.length
      ? await this.dataSource.query(
          `SELECT group_id, qty::float8, unit_weight::float8, has_stock_portion, stock_qty::float8
           FROM sales.quotation_external_parts
           WHERE group_id = ANY($1::uuid[])`,
          [groupIds],
        )
      : [];

    const linesByQuotation = new Map<string, LineRow[]>();
    for (const l of lineRows) {
      const list = linesByQuotation.get(l.quotation_id) ?? [];
      list.push(l);
      linesByQuotation.set(l.quotation_id, list);
    }

    const partsByGroup = new Map<string, PartRow[]>();
    for (const p of partRows) {
      const list = partsByGroup.get(p.group_id) ?? [];
      list.push(p);
      partsByGroup.set(p.group_id, list);
    }

    const groupsByQuotation = new Map<string, GroupRow[]>();
    for (const g of groupRows) {
      const list = groupsByQuotation.get(g.quotation_id) ?? [];
      list.push(g);
      groupsByQuotation.set(g.quotation_id, list);
    }

    const rawQuotations: RawQuotation[] = quotationRows.map((q) => {
      const groups: RawGroup[] = (groupsByQuotation.get(q.id) ?? []).map((g) => ({
        id: g.id,
        sourceName: g.source_name,
        sourceType: g.source_type as RawGroup['sourceType'],
        country: g.country,
        currency: g.currency.trim(),
        exchangeRate: g.exchange_rate,
        actualExchangeRate: g.actual_exchange_rate,
        bufferPercent: g.buffer_percent,
        exchangeRateDate: g.exchange_rate_date,
        shippingCost: g.shipping_cost,
        shippingCostFc: g.shipping_cost_fc,
        transferFee: g.transfer_fee,
        importTax: g.import_tax,
        importTaxPercent: g.import_tax_percent,
        containsStockItems: g.contains_stock_items,
        sortOrder: g.sort_order,
        parts: (partsByGroup.get(g.id) ?? []).map((p) => ({
          groupId: p.group_id,
          qty: p.qty,
          unitWeight: p.unit_weight,
          hasStockPortion: p.has_stock_portion,
          stockQty: p.stock_qty,
        })),
      }));

      const lines: RawLine[] = (linesByQuotation.get(q.id) ?? []).map((l) => ({
        lineType: l.line_type as RawLine['lineType'],
        description: l.description,
        quantity: l.quantity,
        unitPrice: l.unit_price,
        unit: l.unit,
        unitCost: l.unit_cost,
        unitCostForeign: l.unit_cost_foreign,
        markupPercent: l.markup_percent,
        priceIncludesVat: l.price_includes_vat,
        externalGroupId: l.external_group_id,
        sortOrder: l.sort_order,
        importTaxAmount: l.import_tax_amount,
        importTaxPercent: l.import_tax_percent,
      }));

      return {
        id: q.id,
        number: q.number,
        status: q.status as QuotationStatusFilter,
        projectId: q.project_id,
        projectName: q.project_name,
        clientName: q.client_name,
        projectClientName: q.project_client_name,
        issueDate: q.issue_date,
        sentAt: q.sent_at,
        acceptedAt: q.accepted_at,
        workStatus: q.work_status ?? null,
        discountAmount: q.discount_amount,
        discountPercent: q.discount_value ?? null,
        ctlTotal: q.ctl_total,
        totalDue: q.total_due,
        shippingTotal: q.shipping_total,
        partsSubtotal: q.parts_subtotal,
        description: q.description ?? null,
        updatedAt: q.updated_at ?? null,
        lines,
        groups,
      };
    });

    return rawQuotations;
  }
}
