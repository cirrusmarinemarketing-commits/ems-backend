// Pure gross-profit calculator for the Cost & Profit report
// (claude_prompt.txt: "Cost & Profit report"). No NestJS imports, no I/O --
// the service layer fetches rows and hands them to buildCostProfitReport();
// every money/date computation described in the task's "Business rules"
// section lives in here so it can be unit-tested directly (see
// cost-profit-calculator.spec.ts) instead of being scattered across SQL.

export const VAT_RATE = 0.07;

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// ROUNDUP to the nearest `stepThb` (THB 10 for non-THB shipping, THB 1 for
// THB), done in integer cents to avoid float drift -- same pattern as the
// existing `calculateSellingPrice`/`lotShipping` helpers in
// quotations/frontend/src/utils/externalPartsAllocation.ts.
export function roundUpToStep(amount: number, stepThb: number): number {
  const amountCents = Math.round(amount * 100);
  const stepCents = Math.round(stepThb * 100);
  return (Math.ceil(amountCents / stepCents) * stepCents) / 100;
}

// Bangkok-local calendar date (YYYY-MM-DD) of a UTC instant. Used for both
// the status-date shown to the user and the month-bucket filter -- a DATE
// column (issue_date) has no time component and needs no conversion, but a
// TIMESTAMPTZ (accepted_at/sent_at) must be localized before its calendar
// day/month can be read.
export function bangkokDateOf(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(instant);
}

export function bangkokMonthOf(instant: Date): string {
  return bangkokDateOf(instant).slice(0, 7);
}

export function bangkokCurrentMonth(): string {
  return bangkokMonthOf(new Date());
}

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

// claude_prompt.txt ("Cost & Profit report: list quotations of every
// status, count only accepted ones in all totals"): widened from
// 'accepted' | 'sent' to the real, full `sales.quotation_status` enum
// (read from the live DB catalog: draft, sent, accepted, rejected,
// expired -- no other value exists). The report page now asks for all
// five; the dashboard endpoint keeps asking for `['accepted']` only
// (unchanged, see cost-profit.service.ts getMonthlyCostProfitReport and
// buildMonthlyCostProfitReport below), and any other caller can still ask
// for a subset -- this type and the `statuses` filter mechanism itself
// are unchanged in shape, just wider.
export type QuotationStatusFilter = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';

export type ReportLineKind = 'part' | 'stock' | 'shipping' | 'import_tax' | 'ctl' | 'discount';
export type ReportGroupKind = 'external' | 'stock' | 'other';

// --- Raw input shapes (assembled by the service layer from SQL rows) ---

export type RawLine = {
  lineType: 'stock' | 'external' | 'shipping' | 'import_tax' | 'ctl' | 'other';
  description: string;
  quantity: number;
  unitPrice: number;
  unit: string | null;
  unitCost: number | null;
  unitCostForeign: number | null;
  markupPercent: number | null;
  priceIncludesVat: boolean;
  externalGroupId: string | null;
  sortOrder: number;
  // claude_prompt.txt ("Cost & Profit report — shipping/import tax as
  // reference rows"): the stored per-part import tax amount
  // (sales.quotation_external_parts.import_tax_amount, joined via this
  // line's external_part_id), when this line is an external part and that
  // column was populated at save time. Null for every other line kind.
  importTaxAmount: number | null;
  // The part's stored import tax rate (quotation_external_parts.import_tax_percent); optional for older callers
  importTaxPercent?: number | null;
};

export type RawExternalPart = {
  groupId: string;
  qty: number;
  unitWeight: number;
  hasStockPortion: boolean;
  stockQty: number;
};

export type RawGroup = {
  id: string;
  sourceName: string;
  sourceType: 'import' | 'local_supplier' | 'local_purchase';
  country: string;
  currency: string;
  exchangeRate: number;
  actualExchangeRate: number | null;
  bufferPercent: number | null;
  exchangeRateDate: string | null;
  shippingCost: number;
  shippingCostFc: number | null;
  transferFee: number | null;
  importTax: number;
  importTaxPercent: number | null;
  containsStockItems: boolean;
  sortOrder: number;
  parts: RawExternalPart[];
};

export type RawQuotation = {
  id: string;
  number: string;
  status: QuotationStatusFilter;
  projectId: string | null;
  projectName: string | null;
  clientName: string | null;
  projectClientName: string | null;
  issueDate: string; // YYYY-MM-DD
  sentAt: Date | null;
  acceptedAt: Date | null;
  // Job status of an accepted quotation; 'cancelled' is left out of accepted-only totals (PAYMENT_WORK_STATUS_SPEC §3.4)
  workStatus?: string | null;
  // claude_prompt.txt (this round, "revenue = stored total due"): the raw
  // `sales.quotations.discount_amount` column -- nullable in schema 25 (no
  // NOT NULL constraint). This IS "quotationDiscountAmount" from the task's
  // own wording; kept under its pre-existing name since it was already
  // exactly this column (the old `discount.amountIncVat` display field was
  // already derived from it unchanged -- only the TYPE widens to allow null).
  discountAmount: number | null;
  // claude_prompt.txt ("show the discount percentage..."): the raw
  // `sales.quotations.discount_value` column -- "only stores how many
  // percent were discounted... read it as is. Do not compute it, do not
  // derive it from the amount, do not check discount_type." Null when the
  // column itself is null, or (for rows sourced from the monthly endpoint's
  // query, which does not select this column) always null -- that endpoint
  // is explicitly not touched by this change.
  discountPercent: number | null;
  ctlTotal: number;
  // claude_prompt.txt (this round): "quotationTotalDue" from the task's own
  // wording -- the raw `sales.quotations.total` column (nullable in schema
  // 25; see cost-profit.service.ts/PROGRESS_LOG.md for confirmation this is
  // the exact figure the quotation page/PDF shows as "Total Due"). Renamed
  // from `headerTotal`: it is now BOTH the quotation's displayed revenue
  // AND the reconcile cross-check value (the same column always was both,
  // just only used for the latter before this round).
  totalDue: number | null;
  // claude_prompt.txt ("shipping price rule B"): the stored header
  // shipping total, used only to detect which pricing rule (A or B) this
  // quotation was originally saved under -- see detectShippingRule().
  shippingTotal: number;
  // claude_prompt.txt ("Cost & Profit report display improvements"): used
  // only to compute discount.percentOfPartsSubtotal.
  partsSubtotal: number;
  // claude_prompt.txt ("Cost & Profit report: export one quotation as
  // PDF"), rule 3: new read-only field -- `sales.quotations.description`,
  // needed for the PDF's merged Quotation # cell ("quotation number, then
  // the quotation description underneath"). Null when the column itself is
  // null, or (for rows sourced from the monthly endpoint's query, which
  // does not select this column) always null -- that endpoint is untouched.
  description: string | null;
  // claude_prompt.txt ("Cost & Profit PDF: header date = the quotation's
  // updated date"): new read-only field -- `sales.quotations.updated_at`
  // (timestamptz, NOT NULL in schema 25). Null only when the column itself
  // wasn't selected (the monthly endpoint's query, untouched, same pattern
  // as `description` above), never because the stored value is actually null.
  updatedAt: Date | null;
  lines: RawLine[];
  groups: RawGroup[];
};

// --- Output shapes ---

export type ReportTotals = {
  // claude_prompt.txt (this round, "revenue = stored total due"): no longer
  // computed from lines at all -- at quotation level this is simply
  // `quotationTotalDue` (RawQuotation.totalDue), passed straight through,
  // INCLUDING its nullability ("if it is NULL, expose null... exclude it
  // from sums"). At project/grand level this is the plain sum of member
  // quotations' revenue, treating a null quotation as a zero contribution
  // (see mergeTotals()) -- so a project/grand total is itself never null
  // even when one of its quotations is. Renamed meaning (not name) from the
  // prior round's line-summed `revenueIncVat` -- "Remove from the
  // quotation/project/grand totals the previous computed revenue (parts +
  // shipping + import tax)" is exactly this change.
  revenueIncVat: number | null;
  // Total cost = Σ costed part/stock cost + Σ shipping cost + Σ import tax
  // -- UNCHANGED from the prior round ("Cost stays as it is today").
  costQuoted: number;
  costBank: number;
  // claude_prompt.txt: "bufferGain unchanged (parts only)" -- tracked via
  // these two fields (part/stock cost only, excluding shipping) so bufferGain
  // keeps its pre-existing parts-only meaning even though costQuoted/costBank
  // above now also include shipping/import-tax cost.
  costItemsQuoted: number;
  costItemsBank: number;
  // claude_prompt.txt (this round): `profit = revenue (stored total) - cost`
  // directly -- null whenever `revenueIncVat` is null (a quotation with no
  // stored total has no profit figure either, not a replacement computation).
  profitQuoted: number | null;
  profitBank: number | null;
  // claude_prompt.txt ("Cost & Profit report: list quotations of every
  // status, count only accepted ones in all totals"): widened to `| null`
  // -- at project/grand level, null when no ACCEPTED quotation contributed
  // to this bucket (decision 5: "its header total cells show -- (not
  // 0.00)"). At quotation level this is still never null (every single
  // quotation's own bufferGain is a real number, unaffected).
  bufferGain: number | null;
  linesWithoutCost: number;
  // claude_prompt.txt: "unchanged in definition. Do not rename passThrough*
  // unless a compile error forces it" -- still just informational subtotals
  // (shipping/import tax are cost, never revenue, this round too) feeding
  // the Revenue KPI sub-line and profitExcelBasis/discountScenarios below.
  passThroughImportTax: number;
  passThroughShipping: { cost: number; priceIncVat: number };
};

export type ReportLine = {
  kind: ReportLineKind;
  name: string;
  qty: number;
  unit: string | null;
  unitCostFc: number | null;
  markupPercent: number | null;
  unitPriceIncVat: number | null;
  // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
  // the quotation TOTAL..."): back to meaning exactly what its name says --
  // the VAT-INCLUSIVE line TOTAL as saved in the quotation (part/stock:
  // qty × unit price inc. VAT, the v197 ceil-to-10 price included
  // automatically; shipping: the customer amount; import tax: the tax
  // amount; ctl/discount: their own already-inc.-VAT stored amounts, see
  // buildCtlLine/buildDiscountLine). The v196/v197 rounds had repurposed
  // this field to hold the markup-price-WITHOUT-VAT for part/stock lines
  // (despite the "do not rename" instruction, the MEANING had drifted) --
  // reverted here; see `revenueExVat` below for where that without-VAT
  // figure now lives, derived the other way around (from this TOTAL, VAT
  // removed, not from cost × markup).
  revenueIncVat: number;
  // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
  // the quotation TOTAL; profit and margin use revenue without VAT derived
  // from that TOTAL"), Change 2: `revenueIncVat` above, with VAT removed --
  // NOT re-derived from cost × markup (`priceBeforeVat()`, which predates
  // the v197 ceil-to-10 rounding and would not equal this line's real TOTAL
  // with VAT removed). This is what Profit/Margin are computed from now,
  // everywhere (ItemRow, the Total row, twoTotals, discountScenarios) --
  // `revenueIncVat` itself is display-only for Profit/Margin purposes again.
  revenueExVat: number;
  costQuoted: number | null;
  costBank: number | null;
  costKnown: boolean;
  // claude_prompt.txt ("Cost & Profit report — shipping/import tax as
  // reference rows"): per-PART import tax (kind 'part' lines only; always
  // null for 'stock' and every other kind). Not counted in any total --
  // display only. See computeImportTaxAmount() for the stored-vs-fallback
  // source rule.
  importTaxAmount: number | null;
  // Rate behind importTaxAmount (same stored-vs-fallback rule); display only
  importTaxPercent: number | null;
  // claude_prompt.txt ("Cost & Profit report: export one quotation as
  // PDF"), rule 3: new read-only field -- per-unit THB cost ("Cost price
  // THB Per Unit" column), 'part'/'stock' lines only, null otherwise. This
  // is the same value already fetched as RawLine.unitCost (confirmed live
  // against `quotation_external_parts.unit_cost_thb` for QTM261014002 --
  // identical figure, see PROGRESS_LOG.md), so no new SQL column/join was
  // needed -- just surfacing the field already read into RawLine.
  unitCostThb: number | null;
};

export type ReportGroup = {
  kind: ReportGroupKind;
  groupId: string | null;
  sourceName: string;
  country: string | null;
  sourceType: string | null;
  currency: string | null;
  exchangeRate: number | null;
  actualExchangeRate: number | null;
  bufferPercent: number | null;
  exchangeRateDate: string | null;
  bankRateMissing: boolean;
  // claude_prompt.txt ("Cost & Profit report — shipping/import tax as
  // reference rows"): raw transfer fee (THB), surfaced so the frontend can
  // build the reference block's "<lot> · <CUR> <fc> × <rate> + transfer fee
  // <fee>" sub-text without re-deriving it from the line's own name string.
  transferFee: number | null;
  lines: ReportLine[];
};

export type ReportReconcile = {
  // claude_prompt.txt: "keep reconcile exactly as it is... do not change it"
  // -- unchanged in MEANING (still the stored total vs. the computed
  // VAT-inclusive line sum); only the TYPE widens to `| null` since the
  // underlying column (`total`) is nullable and there is nothing to
  // reconcile against when it's absent.
  headerTotal: number | null;
  computedIncVat: number;
  diff: number | null;
};

// claude_prompt.txt ("Cost & Profit report display improvements"): null
// when there is no discount on this quotation.
export type ReportDiscount = {
  amountIncVat: number;
  percentOfPartsSubtotal: number;
} | null;

// claude_prompt.txt ("... discount-price table, Excel basis"): "what if
// this quotation's items AND shipping were discounted d%, Excel-style" --
// always present (never null, even when the quotation already carries its
// own discount -- the prices here are deliberately BEFORE that discount,
// matching the user's Excel sheet). `profit`/`margin` stay the pre-existing
// items-only, quoted-basis-only definition from the prior round, unchanged
// in meaning; `profitExcelBasis` is the new Excel-equivalent figure, also
// quoted-basis only (the discount table itself was never basis-toggle-aware
// -- same asymmetry the prior round's plain `profit` field already had).
export type ReportDiscountScenario = {
  discountPercent: number;
  totalPriceIncVat: number;
  profit: number;
  profitExcelBasis: number;
  margin: number;
  // claude_prompt.txt ("Cost & Profit report: two totals, numbers equal to
  // the Excel sheet"): additive fields for the report page's discount table
  // -- "Discount | Quotation total | Revenue | Cost | Profit | Margin",
  // Quotation total/Revenue per the task's own Definitions ("Revenue =
  // goods price x (1-d); Quotation total = Revenue + shipping charged +
  // import tax, import tax stays at its undiscounted amount"); Cost is
  // constant across every row (the quotation's own two-totals Cost, see
  // ReportTwoTotals), so both basis variants are carried here too since,
  // unlike the four fields above, this Cost/Profit pair IS basis-aware (the
  // four fields above were already quoted-basis-only; not revisited here).
  quotationTotal: number;
  revenue: number;
  costQuoted: number;
  costBank: number;
  profitQuoted: number;
  profitBank: number;
  marginQuoted: number;
  marginBank: number;
};

// claude_prompt.txt ("Cost & Profit report: two totals, numbers equal to
// the Excel sheet"): the report page's own pair of totals, kept entirely
// separate from `ReportTotals` above so the dashboard endpoint (which reads
// `ReportTotals.revenueIncVat/costQuoted/costBank/profitQuoted/profitBank`
// via the same shared buildQuotation()) never sees a different number for
// any field it already reads -- see cost-profit.service.ts/PROGRESS_LOG.md.
// - quotationTotal: unchanged meaning from the old `totals.revenueIncVat`
//   (the stored `sales.quotations.total`) -- duplicated here under its new
//   name so the report page has one self-contained "two totals" bundle.
// claude_prompt.txt ("Cost & Profit: both sides include shipping, transfer
// fee and import tax"), Part B -- current composition (see buildQuotation()'s
// own, more detailed comment at the twoTotals/revenueTwo/costQuotedTwo
// assignment for the full derivation):
// - revenue: goods revenue (markup price, no VAT) minus the quotation's own
//   discount, PLUS customer-charged shipping (no VAT) and customer-charged
//   import tax. The v196 round had excluded both of the latter two; this
//   round adds them back.
// - costQuoted/costBank: item cost + shipping cost (THB, transfer fee
//   included) + import tax. The v196 round had excluded shipping entirely;
//   this round adds shipping (with its transfer fee) and import tax back.
//   This now matches `ReportTotals.costQuoted/costBank`'s composition in
//   substance (both include shipping+import tax), though the two types
//   remain intentionally separate (see the dashboard note above).
// claude_prompt.txt ("Cost & Profit report: list quotations of every
// status, count only accepted ones in all totals"): every field widened
// to `| null` -- at project/grand level, null when no ACCEPTED quotation
// contributed to this bucket (decision 5: project header cells show "--",
// not 0.00). At quotation level, only `quotationTotal` was ever null
// before (a quotation with no stored total); the other four stay real
// numbers at quotation level (a single quotation's own revenue/cost/
// profit are always computable), the wider type exists only to let the
// SAME type serve project/grand level's "no accepted" case too.
export type ReportTwoTotals = {
  quotationTotal: number | null;
  revenue: number | null;
  costQuoted: number | null;
  costBank: number | null;
  profitQuoted: number | null;
  profitBank: number | null;
};

export type ReportQuotation = {
  id: string;
  number: string;
  // claude_prompt.txt ("Cost & Profit report: export one quotation as
  // PDF"), rule 3: new read-only field -- straight pass-through of
  // RawQuotation.description (`sales.quotations.description`).
  description: string | null;
  // claude_prompt.txt ("Cost & Profit PDF export: fixes"), rule 3: new
  // read-only field -- straight pass-through of RawQuotation.issueDate
  // (`sales.quotations.issue_date`). Needed for the PDF's top-right header
  // ("Quotation # / Date:", fix 3) -- that Date is the quotation's own
  // issue date, NOT `statusDate` below (which is accepted_at/sent_at-
  // derived, a different concept, unchanged). `issueDate` was already read
  // into RawQuotation (used internally for month-bucketing) but never
  // exposed on the output type before now.
  issueDate: string;
  // claude_prompt.txt ("Cost & Profit PDF: header date = the quotation's
  // updated date"): new read-only field -- the PDF header's "Date:" now
  // shows this instead of `issueDate` (which stays exactly as it is, still
  // on the response, just unused by that one spot from now on). Bangkok
  // CALENDAR DATE (YYYY-MM-DD) of `sales.quotations.updated_at`, computed
  // here via the same `bangkokDateOf()` already used for `statusDate` below
  // -- a timestamptz converted with its time zone, not the UTC string cut
  // at the "T". Null only when the source row didn't carry `updatedAt`
  // (the monthly endpoint, untouched).
  updatedAt: string | null;
  status: QuotationStatusFilter;
  workStatus: string | null;
  statusDate: string;
  statusDateEstimated: boolean;
  totals: ReportTotals;
  // claude_prompt.txt ("... two totals, numbers equal to the Excel sheet"):
  // the new Quotation-total/Revenue/Cost/Profit pair -- see ReportTwoTotals.
  twoTotals: ReportTwoTotals;
  reconcile: ReportReconcile;
  discount: ReportDiscount;
  // claude_prompt.txt ("show the discount percentage..."): straight
  // pass-through of RawQuotation.discountPercent -- no formula, no
  // derivation, not tied to `discount` above (which stays exactly as it
  // was; this is a separate field, never reused or renamed from it).
  discountPercent: number | null;
  discountScenarios: ReportDiscountScenario[];
  // claude_prompt.txt ("... Excel basis"): total selling price inc. VAT
  // (items + shipping, BEFORE the quotation's own discount) minus total
  // cost (items + shipping cost = shipping_cost + transfer_fee). Import tax
  // excluded. Two variants, mirroring profitQuoted/profitBank, so the
  // page's existing Quoted/Bank toggle drives this card the same way it
  // already drives the plain Profit card.
  profitExcelBasisQuoted: number;
  profitExcelBasisBank: number;
  groups: ReportGroup[];
};

export type ReportProject = {
  projectId: string | null;
  name: string;
  clientName: string;
  totals: ReportTotals;
  // claude_prompt.txt ("... two totals"): project-level sum of the member
  // quotations' twoTotals -- see mergeTwoTotals()/finalizeTwoTotals().
  twoTotals: ReportTwoTotals;
  // claude_prompt.txt: "Project and grand totals: profitExcelBasis = sum of
  // the quotations' rounded values" -- a plain sum of each quotation's own
  // already-rounded figure, not re-derived from re-aggregated inputs.
  profitExcelBasisQuoted: number;
  profitExcelBasisBank: number;
  quotations: ReportQuotation[];
};

export type CostProfitReport = {
  month: string;
  statuses: QuotationStatusFilter[];
  totals: ReportTotals;
  // claude_prompt.txt ("... two totals"): grand (page) total of twoTotals.
  twoTotals: ReportTwoTotals;
  profitExcelBasisQuoted: number;
  profitExcelBasisBank: number;
  projects: ReportProject[];
};

// --- Shipping: the one named formula required by the task, so the pricing
// rule can be changed in one place later. Ported from
// quotations/frontend/src/utils/externalPartsAllocation.ts's
// `lotShipping`/`customerShippingForQuotation` -- the backend never had an
// equivalent (the frontend computes `shippingTotal` and sends it as a
// pre-computed number; `quotation-build.util.ts` just stores whatever it is
// given). Duplication noted in the report per the task's own instruction.
//
// claude_prompt.txt ("shipping price rule B"): two pricing rules for a
// new-style group (shippingCostFc not null):
//   A (old): ROUNDUP(shipping_cost * 1.07 + transfer_fee, step)      -- fee added AFTER VAT
//   B (new): ROUNDUP((shipping_cost + transfer_fee) * 1.07, step)    -- fee added BEFORE VAT
// Legacy groups (shippingCostFc null) are rule-agnostic -- same weight-
// ratio-split formula either way, per the task's own instruction to leave
// it untouched. Which rule applies is chosen PER QUOTATION (not per group),
// by detectShippingRule() below, matching the quotation's stored header
// shipping_total -- never decided by when the group happens to be edited.

export type ShippingRule = 'A' | 'B';

export function shippingCustomerAmount(group: RawGroup, rule: ShippingRule): number {
  const shippingCost = round2(group.shippingCost);
  // "transfer fee applies only when shipping > 0" (task's own wording).
  const transferFee = shippingCost > 0 ? round2(group.transferFee ?? 0) : 0;

  // Weight-ratio stock/customer split -- applies to BOTH legacy and
  // new-style groups whenever containsStockItems is set (matches
  // quotations/frontend's customerShippingForQuotation() exactly, which
  // splits the already-rounded lot.customerShipping for a new-style group
  // the same way it splits the legacy formula's result). Found and fixed
  // here: this backend previously only split legacy groups, silently
  // overstating customer-facing shipping revenue for any new-style group
  // that also had a stock portion.
  const boxWeight = group.parts.reduce((sum, p) => sum + p.qty * p.unitWeight, 0);
  const stockWeight = group.containsStockItems
    ? group.parts.reduce((sum, p) => sum + (p.hasStockPortion ? p.stockQty * p.unitWeight : 0), 0)
    : 0;
  const ratio = group.containsStockItems && boxWeight > 0 ? stockWeight / boxWeight : 0;

  if (group.shippingCostFc == null) {
    // Legacy group: weight-ratio split, then *1.07, no ROUNDUP step --
    // identical under either rule label.
    const stockPortion = round2(shippingCost * ratio);
    const customerPortion = round2(shippingCost - stockPortion);
    return round2(customerPortion * (1 + VAT_RATE));
  }

  const step = group.currency === 'THB' ? 1 : 10;
  const preStep =
    rule === 'A' ? shippingCost * (1 + VAT_RATE) + transferFee : (shippingCost + transferFee) * (1 + VAT_RATE);
  const lotCustomerAmount = roundUpToStep(preStep, step);
  if (ratio === 0) return lotCustomerAmount;
  const stockPortion = round2(lotCustomerAmount * ratio);
  return round2(lotCustomerAmount - stockPortion);
}

// Per-quotation rule selection: sum every group's shipping under A and
// under B (legacy groups contribute the same amount to both sums), compare
// each sum to the quotation's stored header shipping_total within a 0.005
// tolerance. Both match (e.g. no shipping, or no transfer fee) -> B. Only
// one matches -> that one. Neither matches -> A, and the mismatch surfaces
// naturally via the existing reconcile "total differs" check (no separate
// flag needed).
const SHIPPING_RULE_TOLERANCE = 0.005;

export function detectShippingRule(groups: RawGroup[], storedShippingTotal: number): ShippingRule {
  const sumFor = (rule: ShippingRule) => round2(groups.reduce((sum, g) => sum + shippingCustomerAmount(g, rule), 0));
  const sumA = sumFor('A');
  const sumB = sumFor('B');
  const bMatches = Math.abs(sumB - storedShippingTotal) <= SHIPPING_RULE_TOLERANCE;
  const aMatches = Math.abs(sumA - storedShippingTotal) <= SHIPPING_RULE_TOLERANCE;
  if (bMatches) return 'B';
  if (aMatches) return 'A';
  return 'A';
}

export type ShippingResult = { customerAmount: number; revenueExVat: number; costQuoted: number; costBank: number };

export function shippingRevenueExVat(group: RawGroup, rule: ShippingRule): ShippingResult {
  const shippingCost = round2(group.shippingCost);
  const transferFee = shippingCost > 0 ? round2(group.transferFee ?? 0) : 0;
  const customerAmount = shippingCustomerAmount(group, rule);

  const revenueExVat = round2(customerAmount / (1 + VAT_RATE));
  const costQuoted = shippingCost + transferFee;
  const costBank =
    group.shippingCostFc != null && group.actualExchangeRate != null
      ? round2(group.shippingCostFc * group.actualExchangeRate) + transferFee
      : costQuoted;

  return { customerAmount, revenueExVat, costQuoted, costBank };
}

function bankRateMissingForGroup(group: RawGroup): boolean {
  return group.currency !== 'THB' && group.actualExchangeRate == null;
}

// claude_prompt.txt ("... margin/cost calculation" round): lineRevenueIncVat
// (the prior "unit price inc. VAT x qty, grossed up if stored ex-VAT"
// formula) is removed -- its only call site was buildPartOrStockLine's
// revenueIncVat above, now priceBeforeVat()-based. No other kind's
// revenueIncVat (shipping/import_tax/ctl/discount) ever used it.

// claude_prompt.txt ("Cost & Profit report — shipping/import tax as
// reference rows"): per-part import tax amount -- the stored column is the
// source of truth whenever it's populated (confirmed live: every part of
// the two real "Blue Dragonfly" quotations already carries one, written by
// quotations.service.ts from the part's own importTaxPercent at save time).
// The computed fallback is for older rows saved before that column existed
// -- same base as the quotation page's own lot-level math (line total inc.
// VAT, before the quotation's discount, shipping excluded). Null whenever
// this line has no group, or its lot has no import tax at all.
function computeImportTaxAmount(line: RawLine, group: RawGroup | null, hasImportTaxLineStored: boolean): number | null {
  if (!group || !hasImportTaxLineStored) return null;
  if (line.importTaxAmount != null) return round2(line.importTaxAmount);
  if (group.importTaxPercent == null || group.importTaxPercent <= 0) return null;
  const lineTotalIncVat = round2(line.unitPrice * line.quantity);
  return round2(lineTotalIncVat * (group.importTaxPercent / 100));
}

// Percent shown next to computeImportTaxAmount: the part's stored rate when the stored amount is used, else the lot's rate
function computeImportTaxPercent(line: RawLine, group: RawGroup | null, hasImportTaxLineStored: boolean): number | null {
  if (!group || !hasImportTaxLineStored) return null;
  if (line.importTaxAmount != null) return line.importTaxPercent ?? null;
  if (group.importTaxPercent == null || group.importTaxPercent <= 0) return null;
  return group.importTaxPercent;
}

// claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match the
// quotation TOTAL..."), Step 0.1/Change 1: this is the v196 "markup price
// WITHOUT VAT = cost x (1 + markup)" helper -- no longer used as a line's
// revenue basis (see buildPartOrStockLine below, reverted to the real
// line TOTAL). Left in place per the task's own instruction ("leave the
// helper in place; report whether it is still used anywhere") -- it has
// NO remaining call site after this change (confirmed by search), so it
// is now fully dead code, kept rather than deleted since deleting it
// wasn't asked for. The original v196 comment explaining the formula
// itself (cost * (1 + markup/100), confirmed already stored at save time
// as `price_before_vat`, not invented) is preserved below for context.
//
// claude_prompt.txt ("Cost & Profit page — change margin/cost calculation
// and adjust the quotation card layout"), Change 1 (v196, now reverted
// above): "revenue for profit/margin purposes = the markup price WITHOUT
// VAT = cost x (1 + markup)". This exact formula (cost * (1 +
// markup/100)) is already computed and stored at save time as
// `price_before_vat` on sales.quotation_external_parts
// (quotations.service.ts:364,629) -- confirmed, not invented. It is NOT
// stored anywhere for stock lines (quotation_lines carries unit_cost/
// markup_percent but no price_before_vat column), so this re-derives it
// uniformly for both kinds from the same unitCost/markupPercent fields
// RawLine already carries, rather than adding a new join for parts only.
// Null unitCost (cost unknown) -> 0, matching ReportLine.revenueIncVat's
// non-nullable `number` type (same "no basis to compute, treat as 0" the
// line's own costQuoted/costBank already apply) -- Profit/Margin for such
// a line still independently show "--" via the existing costKnown guard
// in the frontend's ItemRow, so this 0 is never read as "zero profit".
function priceBeforeVat(unitCost: number | null, markupPercent: number | null): number | null {
  if (unitCost == null) return null;
  return round2(unitCost * (1 + (markupPercent ?? 0) / 100));
}

// claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match the
// quotation TOTAL; profit and margin use revenue without VAT derived from
// that TOTAL"), Changes 1 & 2: `revenueIncVat` = qty × the saved unit price
// inc. VAT -- the real line TOTAL (for an external part, this already is
// the v197 ceil-to-10 price, since `line.unitPrice` is read straight from
// the stored `unit_price` column; no recomputation of the selling price
// happens here, same as every other round). `revenueExVat` is that same
// TOTAL with VAT removed, via the existing VAT_RATE constant -- NOT
// re-derived from cost × markup (`priceBeforeVat()`, now unused, see its
// own comment above): Step 0.2 confirmed the calculator does not read the
// stored `price_before_vat`/`vat_amount` columns (cost-profit.service.ts's
// SQL selects `unit_price` only), and even if it did, `price_before_vat`
// predates the v197 ceil-to-10 rounding, so it would not equal this line's
// real TOTAL with VAT removed (confirmed against the task's own sanity
// example: cost 32,180 × 1.54 = 49,557.20/unit, NOT the 53,030/1.07 =
// 49,560.75 the task's own numbers require). Division by the existing
// VAT_RATE constant is therefore not just the fallback, it is the only
// correct source for this figure.
function buildPartOrStockLine(line: RawLine, group: RawGroup | null, hasImportTaxLineStored: boolean): ReportLine {
  const kind: ReportLineKind = line.lineType === 'stock' ? 'stock' : 'part';
  const revenueIncVat = round2(line.unitPrice * line.quantity);
  const revenueExVat = round2(revenueIncVat / (1 + VAT_RATE));

  const costKnown = line.unitCost != null;
  const costQuoted = costKnown ? round2((line.unitCost as number) * line.quantity) : null;

  let costBank = costQuoted;
  if (costKnown && group && line.unitCostForeign != null && group.currency !== 'THB' && group.actualExchangeRate != null) {
    costBank = round2(line.unitCostForeign * group.actualExchangeRate * line.quantity);
  }

  return {
    kind,
    name: line.description,
    qty: line.quantity,
    unit: line.unit,
    unitCostFc: group && group.currency !== 'THB' ? line.unitCostForeign : null,
    markupPercent: line.markupPercent,
    unitPriceIncVat: line.unitPrice,
    revenueIncVat,
    revenueExVat,
    costQuoted,
    costBank,
    costKnown,
    importTaxAmount: computeImportTaxAmount(line, group, hasImportTaxLineStored),
    importTaxPercent: computeImportTaxPercent(line, group, hasImportTaxLineStored),
    unitCostThb: line.unitCost,
  };
}

function buildShippingLine(group: RawGroup, rule: ShippingRule): ReportLine {
  const { customerAmount, revenueExVat, costQuoted, costBank } = shippingRevenueExVat(group, rule);
  const transferFee = round2(group.transferFee ?? 0);
  const name =
    group.shippingCostFc != null
      ? `Shipping ${group.currency} ${group.shippingCostFc.toFixed(2)} + transfer fee ${transferFee.toFixed(2)}`
      : `Shipping (${round2(group.shippingCost).toFixed(2)} THB) + transfer fee ${transferFee.toFixed(2)}`;

  return {
    kind: 'shipping',
    name,
    qty: 1,
    unit: null,
    unitCostFc: group.shippingCostFc,
    markupPercent: null,
    unitPriceIncVat: customerAmount,
    // claude_prompt.txt (this round): "Shipping line: revenue = customer
    // price inc. VAT ... No longer passThrough" -- the VAT-inclusive
    // customer amount IS the revenue now (previously this field held the
    // ex-VAT amount and the line was excluded from every total).
    revenueIncVat: customerAmount,
    // claude_prompt.txt ("... line Revenue inc. VAT match the quotation
    // TOTAL..."): shippingRevenueExVat()'s own `revenueExVat` field --
    // already computed there (and, since v197, already summed into
    // twoTotals.revenue/discountScenarios as shippingRevenueExVatTotal) --
    // surfaced on the line itself too, for the same reason every other
    // kind below now carries one: a uniform per-line field, even though
    // ItemRow never renders shipping lines (they get their own
    // ShippingRow/table, no Profit column).
    revenueExVat,
    costQuoted,
    costBank,
    costKnown: true,
    importTaxAmount: null,
    importTaxPercent: null,
    unitCostThb: null,
  };
}

function buildImportTaxLine(group: RawGroup): ReportLine {
  const amount = round2(group.importTax);
  return {
    kind: 'import_tax',
    name: `Import tax ${group.importTaxPercent ?? ''}% of lot total`.replace('  ', ' '),
    qty: 1,
    unit: null,
    unitCostFc: null,
    markupPercent: null,
    unitPriceIncVat: amount,
    // claude_prompt.txt (this round): "Import-tax line: revenue = cost = lot
    // import tax amount; profit 0 ... No longer excluded from totals."
    revenueIncVat: amount,
    // claude_prompt.txt ("... two totals"/"Cost & Profit: both sides
    // include shipping, transfer fee and import tax"): import tax is a
    // customs duty, not itself subject to VAT -- this amount already IS
    // the "without VAT" figure (same reasoning already applied to
    // passThroughImportTax at quotation level).
    revenueExVat: amount,
    costQuoted: amount,
    costBank: amount,
    costKnown: true,
    importTaxAmount: null,
    importTaxPercent: null,
    unitCostThb: null,
  };
}

function buildCtlLine(ctlTotal: number): ReportLine {
  return {
    kind: 'ctl',
    name: 'CTL (Commissioning / Travel / Labor)',
    qty: 1,
    unit: null,
    unitCostFc: null,
    markupPercent: null,
    unitPriceIncVat: round2(ctlTotal),
    // claude_prompt.txt (this round): ctl_total is already a VAT-inclusive
    // stored amount (same figure as unitPriceIncVat above) -- the old ex-VAT
    // division made sense only while this field meant "ex-VAT revenue";
    // dropped now that it means "inc.-VAT revenue" everywhere. CTL still
    // does not feed the headline revenue/cost/profit totals at all (see
    // addLineToTotals()) -- this value is for its own row display only.
    revenueIncVat: round2(ctlTotal),
    // claude_prompt.txt ("... line Revenue inc. VAT match the quotation
    // TOTAL..."): mirrors revenueIncVat -- costKnown is false for CTL
    // (unchanged), so ItemRow's costKnown guard means Profit/Margin never
    // read this value anyway; set for type completeness/display-row
    // consistency only, not because it is ever used for a real
    // profit/margin computation.
    revenueExVat: round2(ctlTotal),
    costQuoted: null,
    costBank: null,
    costKnown: false,
    importTaxAmount: null,
    importTaxPercent: null,
    unitCostThb: null,
  };
}

function buildDiscountLine(discountAmount: number): ReportLine {
  return {
    kind: 'discount',
    name: 'Discount',
    qty: 1,
    unit: null,
    unitCostFc: null,
    markupPercent: null,
    unitPriceIncVat: round2(-discountAmount),
    // claude_prompt.txt (this round): discount_amount is already a
    // VAT-inclusive stored amount; see buildCtlLine's comment above for why
    // the old ex-VAT division is gone. Still excluded from the headline
    // totals (see addLineToTotals()) -- point 1 of the task's own decisions:
    // "Revenue of a quotation now equals the quotation's own total BEFORE
    // its discount line, plus nothing else".
    revenueIncVat: round2(-discountAmount),
    // claude_prompt.txt ("... line Revenue inc. VAT match the quotation
    // TOTAL..."): mirrors revenueIncVat -- this line is filtered out of
    // the Items table's rendering and its Total row (see
    // CostAndProfitPage.tsx's `l.kind !== 'discount'` filters) and never
    // reaches ItemRow, so this value is never actually read; set for type
    // completeness only.
    revenueExVat: round2(-discountAmount),
    costQuoted: 0,
    costBank: 0,
    costKnown: true,
    importTaxAmount: null,
    importTaxPercent: null,
    unitCostThb: null,
  };
}

function emptyTotals(): ReportTotals {
  return {
    // Starting accumulator value for project/grand aggregation (see
    // mergeTotals()) -- overwritten directly with `q.totalDue` at the
    // quotation level, never accumulated line-by-line any more.
    revenueIncVat: 0,
    costQuoted: 0,
    costBank: 0,
    costItemsQuoted: 0,
    costItemsBank: 0,
    profitQuoted: 0,
    profitBank: 0,
    bufferGain: 0,
    linesWithoutCost: 0,
    passThroughImportTax: 0,
    passThroughShipping: { cost: 0, priceIncVat: 0 },
  };
}

function addLineToTotals(totals: ReportTotals, line: ReportLine): void {
  // claude_prompt.txt (this round): revenue is no longer summed from lines
  // at all (see buildQuotation() -- it's set directly from `q.totalDue`
  // after this accumulation runs). This function now only ever accumulates
  // COST (+ the linesWithoutCost count + the informational pass-through
  // subtotals) -- ctl and discount lines still never contribute to any of
  // those, same as the prior round.
  if (line.kind !== 'part' && line.kind !== 'stock' && line.kind !== 'shipping' && line.kind !== 'import_tax') return;

  // Informational subtotals (KPI sub-line + profitExcelBasis/discountScenarios).
  if (line.kind === 'shipping') {
    totals.passThroughShipping = {
      cost: round2(totals.passThroughShipping.cost + (line.costQuoted ?? 0)),
      priceIncVat: round2(totals.passThroughShipping.priceIncVat + line.revenueIncVat),
    };
  } else if (line.kind === 'import_tax') {
    totals.passThroughImportTax = round2(totals.passThroughImportTax + line.revenueIncVat);
  }

  if (line.costKnown) {
    totals.costQuoted = round2(totals.costQuoted + (line.costQuoted ?? 0));
    totals.costBank = round2(totals.costBank + (line.costBank ?? 0));
    if (line.kind === 'part' || line.kind === 'stock') {
      totals.costItemsQuoted = round2(totals.costItemsQuoted + (line.costQuoted ?? 0));
      totals.costItemsBank = round2(totals.costItemsBank + (line.costBank ?? 0));
    }
  } else {
    totals.linesWithoutCost += 1;
  }
}

function finalizeTotals(totals: ReportTotals): ReportTotals {
  // claude_prompt.txt: "Profit = revenue (stored total) − cost; margin =
  // profit ÷ revenue" -- null whenever revenue is null (no replacement
  // computation). At project/grand level `revenueIncVat` is always a real
  // number (mergeTotals() already folded any null quotation in as 0), so
  // profit there is only ever null in the degenerate case of zero quotations.
  const profitQuoted = totals.revenueIncVat != null ? round2(totals.revenueIncVat - totals.costQuoted) : null;
  const profitBank = totals.revenueIncVat != null ? round2(totals.revenueIncVat - totals.costBank) : null;
  return {
    ...totals,
    profitQuoted,
    profitBank,
    // claude_prompt.txt: "bufferGain unchanged (parts only)".
    bufferGain: round2(totals.costItemsQuoted - totals.costItemsBank),
  };
}

function mergeTotals(into: ReportTotals, from: ReportTotals): void {
  // claude_prompt.txt: "Revenue of a project/grand total = the sum of the
  // stored totals" -- a null quotation contributes 0 (same numeric effect
  // as "excluding it from sums"), but the quotation itself still appears in
  // `quotations[]` with its own revenue left null.
  into.revenueIncVat = round2((into.revenueIncVat ?? 0) + (from.revenueIncVat ?? 0));
  into.costQuoted = round2(into.costQuoted + from.costQuoted);
  into.costBank = round2(into.costBank + from.costBank);
  into.costItemsQuoted = round2(into.costItemsQuoted + from.costItemsQuoted);
  into.costItemsBank = round2(into.costItemsBank + from.costItemsBank);
  into.linesWithoutCost += from.linesWithoutCost;
  into.passThroughImportTax = round2(into.passThroughImportTax + from.passThroughImportTax);
  into.passThroughShipping = {
    cost: round2(into.passThroughShipping.cost + from.passThroughShipping.cost),
    priceIncVat: round2(into.passThroughShipping.priceIncVat + from.passThroughShipping.priceIncVat),
  };
}

// claude_prompt.txt ("... two totals"): project/grand aggregation for
// ReportTwoTotals -- same "null quotation contributes 0" rule as
// mergeTotals() above, kept as a fully separate accumulator so it never
// touches (or is touched by) the dashboard-feeding ReportTotals fields.
function emptyTwoTotals(): ReportTwoTotals {
  return { quotationTotal: 0, revenue: 0, costQuoted: 0, costBank: 0, profitQuoted: 0, profitBank: 0 };
}

function mergeTwoTotals(into: ReportTwoTotals, from: ReportTwoTotals): void {
  into.quotationTotal = round2((into.quotationTotal ?? 0) + (from.quotationTotal ?? 0));
  into.revenue = round2((into.revenue ?? 0) + (from.revenue ?? 0));
  into.costQuoted = round2((into.costQuoted ?? 0) + (from.costQuoted ?? 0));
  into.costBank = round2((into.costBank ?? 0) + (from.costBank ?? 0));
}

function finalizeTwoTotals(t: ReportTwoTotals): ReportTwoTotals {
  return {
    ...t,
    profitQuoted: round2((t.revenue ?? 0) - (t.costQuoted ?? 0)),
    profitBank: round2((t.revenue ?? 0) - (t.costBank ?? 0)),
  };
}

// claude_prompt.txt ("Cost & Profit report: list quotations of every
// status, count only accepted ones in all totals"), decision 5: "A
// project that has quotations but none accepted still appears; its
// header total cells show -- (not 0.00)." Applied at project AND grand
// level (never at quotation level) -- when zero accepted quotations
// contributed to a bucket, every numeric field on it becomes null so the
// frontend's existing `money()` null -> "--" rendering takes over with no
// frontend logic change.
function nullifyTotalsIfNoAccepted(totals: ReportTotals, hasAccepted: boolean): ReportTotals {
  if (hasAccepted) return totals;
  return { ...totals, revenueIncVat: null, profitQuoted: null, profitBank: null, bufferGain: null };
}

function nullifyTwoTotalsIfNoAccepted(t: ReportTwoTotals, hasAccepted: boolean): ReportTwoTotals {
  if (hasAccepted) return t;
  return { quotationTotal: null, revenue: null, costQuoted: null, costBank: null, profitQuoted: null, profitBank: null };
}

// claude_prompt.txt (this round), section 1.2: "Reuse the existing
// calculator per quotation; do not duplicate the formulas" -- exported so
// the monthly-dashboard aggregation below (and the service layer) can run
// the exact same per-quotation math the main report uses.
export function buildQuotation(q: RawQuotation): ReportQuotation {
  const groups: ReportGroup[] = [];
  const totals = emptyTotals();
  const shippingRule = detectShippingRule(q.groups, q.shippingTotal);

  // Lines actually reconciled against the header total below -- kept
  // separate from `totals` because the reconcile sum includes known AND
  // unknown-cost lines' revenue (it's a VAT-inclusive check against the
  // stored header, not a profit/margin figure).
  let computedIncVat = 0;

  // claude_prompt.txt ("... Excel basis"): bank-basis shipping cost sum,
  // for `profitExcelBasisBank` only -- not exposed on `passThroughShipping`
  // itself (that field's own {cost, priceIncVat} shape is unchanged from
  // the prior round, per this round's own re-stated wording).
  let shippingCostBankTotal = 0;

  // claude_prompt.txt ("Cost & Profit: both sides include shipping,
  // transfer fee and import tax"), Part B: sum of every shipping group's
  // `revenueExVat` (shippingRevenueExVat()'s own ex-VAT customer-shipping
  // figure -- already computed there, just discarded at both of that
  // function's existing call sites until now) -- the "customer-charged
  // shipping... WITHOUT VAT" term Revenue needs below. Basis-independent
  // (there is only one real customer amount), same shape as
  // shippingCostBankTotal above.
  let shippingRevenueExVatTotal = 0;

  // Stock bucket: one synthetic group for every `line_type = 'stock'` row.
  const stockLines = q.lines.filter((l) => l.lineType === 'stock');
  if (stockLines.length) {
    const reportLines = stockLines
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((l) => buildPartOrStockLine(l, null, false));
    reportLines.forEach((rl) => addLineToTotals(totals, rl));
    computedIncVat += stockLines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
    groups.push({
      kind: 'stock',
      groupId: null,
      sourceName: 'In stock',
      country: null,
      sourceType: null,
      currency: 'THB',
      exchangeRate: 1,
      actualExchangeRate: null,
      bufferPercent: null,
      exchangeRateDate: null,
      bankRateMissing: false,
      transferFee: null,
      lines: reportLines,
    });
  }

  // External groups, in their own sort order.
  const sortedGroups = [...q.groups].sort((a, b) => a.sortOrder - b.sortOrder);
  for (const group of sortedGroups) {
    const hasImportTaxLineStored = q.lines.some((l) => l.externalGroupId === group.id && l.lineType === 'import_tax');
    const hasShippingLineStored = q.lines.some((l) => l.externalGroupId === group.id && l.lineType === 'shipping');

    const partLines = q.lines
      .filter((l) => l.externalGroupId === group.id && l.lineType === 'external')
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((l) => buildPartOrStockLine(l, group, hasImportTaxLineStored));

    const reportLines: ReportLine[] = [...partLines];
    if (hasImportTaxLineStored) reportLines.push(buildImportTaxLine(group));
    if (hasShippingLineStored) reportLines.push(buildShippingLine(group, shippingRule));

    reportLines.forEach((rl) => addLineToTotals(totals, rl));

    for (const pl of partLines) computedIncVat += (pl.unitPriceIncVat as number) * pl.qty;
    if (hasImportTaxLineStored) computedIncVat += round2(group.importTax);
    if (hasShippingLineStored) {
      const shipResult = shippingRevenueExVat(group, shippingRule);
      computedIncVat += shipResult.customerAmount;
      shippingCostBankTotal = round2(shippingCostBankTotal + shipResult.costBank);
      shippingRevenueExVatTotal = round2(shippingRevenueExVatTotal + shipResult.revenueExVat);
    }

    groups.push({
      kind: 'external',
      groupId: group.id,
      sourceName: group.sourceName,
      country: group.country,
      sourceType: group.sourceType,
      currency: group.currency,
      exchangeRate: group.exchangeRate,
      actualExchangeRate: group.actualExchangeRate,
      bufferPercent: group.bufferPercent,
      exchangeRateDate: group.exchangeRateDate,
      bankRateMissing: bankRateMissingForGroup(group),
      transferFee: group.shippingCost > 0 ? round2(group.transferFee ?? 0) : null,
      lines: reportLines,
    });
  }

  // "Other" bucket: one synthetic CTL line (from the header ctl_total, not
  // individual ctl-type quotation_lines rows -- the task's own wording,
  // "a line kind: 'ctl'", singular) and one synthetic discount line.
  const otherLines: ReportLine[] = [];
  if (q.ctlTotal > 0) otherLines.push(buildCtlLine(q.ctlTotal));
  if (q.discountAmount > 0) otherLines.push(buildDiscountLine(q.discountAmount));
  if (otherLines.length) {
    otherLines.forEach((rl) => addLineToTotals(totals, rl));
    computedIncVat += q.ctlTotal > 0 ? round2(q.ctlTotal) : 0;
    computedIncVat -= q.discountAmount > 0 ? round2(q.discountAmount) : 0;
    groups.push({
      kind: 'other',
      groupId: null,
      sourceName: 'Other',
      country: null,
      sourceType: null,
      currency: null,
      exchangeRate: null,
      actualExchangeRate: null,
      bufferPercent: null,
      exchangeRateDate: null,
      bankRateMissing: false,
      transferFee: null,
      lines: otherLines,
    });
  }

  // claude_prompt.txt ("Cost & Profit report: list quotations of every
  // status, count only accepted ones in all totals"), Find 2: draft/
  // rejected/expired have no dedicated status-change date (confirmed: no
  // status-history table exists in schema `sales`, only issue_date/
  // sent_at/accepted_at on the row itself) -- the quotation's own
  // issue_date is used for them, and it is NOT an estimate (it's a real,
  // always-present stored value, unlike a missing accepted_at/sent_at for
  // accepted/sent), so statusDateEstimated is false for them.
  const statusDateEstimated =
    q.status === 'accepted' ? q.acceptedAt == null : q.status === 'sent' ? q.sentAt == null : false;
  const statusDate =
    q.status === 'accepted'
      ? (q.acceptedAt ? bangkokDateOf(q.acceptedAt) : q.issueDate)
      : q.status === 'sent'
        ? (q.sentAt ? bangkokDateOf(q.sentAt) : q.issueDate)
        : q.issueDate;

  const diff = q.totalDue != null ? round2(computedIncVat - q.totalDue) : null;

  const discount: ReportDiscount =
    q.discountAmount != null && q.discountAmount > 0
      ? {
          amountIncVat: round2(q.discountAmount),
          percentOfPartsSubtotal: q.partsSubtotal > 0 ? round1((q.discountAmount / q.partsSubtotal) * 100) : 0,
        }
      : null;

  // claude_prompt.txt (this round), point 1: "Revenue of a quotation is NOT
  // calculated any more: it is the value stored in sales.quotations column
  // `total`" -- set directly, bypassing every line-accumulated value above
  // (which now only ever holds cost). No rounding change -- passed through
  // exactly as read from the DB.
  totals.revenueIncVat = q.totalDue;
  const finalizedTotals = finalizeTotals(totals);

  // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
  // the quotation TOTAL..."), Change 1: itemsIncVat sums each part/stock
  // line's `revenueIncVat` -- back to the real VAT-inclusive line TOTAL
  // (the v196/v197 rounds had it summing the markup-price-WITHOUT-VAT
  // basis instead; see ReportLine.revenueIncVat's own comment). This is
  // what directly fixes `quotationTotalScenario` below, which uses this
  // value and must be VAT-inclusive to equal the real quotation total.
  const itemsIncVat = round2(
    groups
      .flatMap((g) => g.lines)
      .filter((l) => l.kind === 'part' || l.kind === 'stock')
      .reduce((sum, l) => sum + l.revenueIncVat, 0),
  );
  // claude_prompt.txt, Change 2: "goods revenue without VAT = sum of the
  // lines' revenue without VAT" -- summed directly from each line's own
  // `revenueExVat` (not derived by dividing itemsIncVat as a whole), per
  // the task's own wording; verified to match the task's sanity example
  // to the cent either way, but summing the already-rounded per-line
  // figures is what the instruction actually describes.
  const itemsExVat = round2(
    groups
      .flatMap((g) => g.lines)
      .filter((l) => l.kind === 'part' || l.kind === 'stock')
      .reduce((sum, l) => sum + l.revenueExVat, 0),
  );
  const shippingPriceIncVat = finalizedTotals.passThroughShipping.priceIncVat;
  const shippingCostQuoted = finalizedTotals.passThroughShipping.cost;

  // claude_prompt.txt ("... Excel basis"): unchanged in FORMULA -- items
  // inc. VAT + shipping inc. VAT − item cost − shipping cost (import tax
  // excluded). NOT named in this round's instructions, so left untouched
  // per "anything derived from a calculation and not named here stays as
  // the code computes it" -- but its VALUE shifts as a disclosed
  // consequence of itemsIncVat reverting to VAT-inclusive (it was already
  // mixing an ex-VAT itemsIncVat with inc-VAT shipping before this round;
  // now itemsIncVat is inc-VAT too, so this is a differently-mixed, still
  // not fully consistent, basis -- reported, not fixed, since it isn't
  // named in this task either).
  const profitExcelBasisQuoted = round2(itemsIncVat + shippingPriceIncVat - finalizedTotals.costItemsQuoted - shippingCostQuoted);
  const profitExcelBasisBank = round2(itemsIncVat + shippingPriceIncVat - finalizedTotals.costItemsBank - shippingCostBankTotal);

  // claude_prompt.txt ("Cost & Profit: both sides include shipping,
  // transfer fee and import tax"), Part B (v197) -- Cost composition is
  // UNCHANGED by this round ("Keep v197's composition... Cost = product
  // cost + shipping cost (incl. transfer fee) + import tax"):
  const costQuotedTwo = round2(finalizedTotals.costItemsQuoted + shippingCostQuoted + finalizedTotals.passThroughImportTax);
  const costBankTwo = round2(finalizedTotals.costItemsBank + shippingCostBankTotal + finalizedTotals.passThroughImportTax);

  // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
  // the quotation TOTAL; profit and margin use revenue without VAT derived
  // from that TOTAL"), Change 2: "Revenue after a discount = goods revenue
  // without VAT x (1 - discount %), which equals (goods TOTAL inc. VAT -
  // discount amount inc. VAT) with VAT removed. Do NOT subtract the
  // VAT-inclusive discount amount from an ex-VAT revenue." -- the quotation's
  // own `discountAmount` is a VAT-INCLUSIVE stored amount, so it is
  // subtracted from the VAT-INCLUSIVE `itemsIncVat` first, and VAT is
  // removed only after that subtraction -- never from `itemsExVat` (the
  // bug this round corrects: the prior two rounds computed
  // `itemsIncVat - discountAmount` where `itemsIncVat` was ALREADY
  // ex-VAT, i.e. exactly "an ex-VAT revenue minus a VAT-inclusive amount").
  // Customer-charged shipping (already ex-VAT, shippingRevenueExVatTotal)
  // and import tax (already without VAT by nature, passThroughImportTax)
  // are added afterwards, same as v197 -- the discount never touches them.
  const goodsRevenueExVatAfterDiscount = round2((itemsIncVat - (q.discountAmount ?? 0)) / (1 + VAT_RATE));
  const revenueTwo = round2(goodsRevenueExVatAfterDiscount + shippingRevenueExVatTotal + finalizedTotals.passThroughImportTax);
  const twoTotals: ReportTwoTotals = {
    quotationTotal: q.totalDue != null ? round2(q.totalDue) : null,
    revenue: revenueTwo,
    costQuoted: costQuotedTwo,
    costBank: costBankTwo,
    profitQuoted: round2(revenueTwo - costQuotedTwo),
    profitBank: round2(revenueTwo - costBankTwo),
  };

  // claude_prompt.txt (this round), section 1.1 point 6: d = 0/10/15/20,
  // k = 1 − d/100. `totalPriceIncVat` excludes import tax (not discounted);
  // `revenue` adds it back; `cost` is the quotation's FULL total cost
  // (items + shipping + import tax, quoted basis -- this table was never
  // basis-toggle-aware, unchanged from the prior round). Algebraically
  // profit == profitExcelBasis here always (import tax cancels on both
  // sides of `profit`), which is also hand-verified against the task's own
  // table in cost-profit-calculator.spec.ts.
  const discountScenarios: ReportDiscountScenario[] = [0, 10, 15, 20].map((discountPercent) => {
    const k = 1 - discountPercent / 100;
    const totalPriceIncVat = round2((itemsIncVat + shippingPriceIncVat) * k);
    const revenue = round2(totalPriceIncVat + finalizedTotals.passThroughImportTax);
    const profit = round2(revenue - finalizedTotals.costQuoted);
    const profitExcelBasis = round2(totalPriceIncVat - finalizedTotals.costItemsQuoted - shippingCostQuoted);
    const margin = revenue > 0 ? round1((profit / revenue) * 100) : 0;

    // claude_prompt.txt ("... two totals"): "Revenue = goods price x (1-d);
    // Quotation total = Revenue + shipping charged + import tax (import tax
    // stays at its undiscounted amount); the discount is taken from the
    // goods price only, never from shipping" -- `revenueScenario` (goods-
    // only) and `quotationTotalScenario` are UNCHANGED by Part B (the
    // task's own hard rule: don't touch the Quotation total calculation).
    // Cost is the quotation's own constant twoTotals Cost (costQuotedTwo/
    // costBankTwo), same in every row, computed above. Both basis variants
    // are carried here (unlike the four fields above, which stayed
    // quoted-basis-only, unchanged).
    const revenueScenario = round2(itemsIncVat * k);
    const quotationTotalScenario = round2(revenueScenario + shippingPriceIncVat + finalizedTotals.passThroughImportTax);
    // claude_prompt.txt ("Cost & Profit: both sides include shipping,
    // transfer fee and import tax"), Part B: "Discount scenarios: Revenue =
    // goods revenue x (1 - discount) + the non-goods revenue (shipping +
    // import tax unchanged)" -- the discount table's own Revenue/Profit/
    // Margin columns. claude_prompt.txt ("... line Revenue inc. VAT match
    // the quotation TOTAL..."), Change 2: the goods portion now uses
    // `itemsExVat * k` (the WITHOUT-VAT goods revenue, scaled by the same
    // k as the inc.-VAT `revenueScenario` above), not `revenueScenario * k`
    // again -- using the inc.-VAT `revenueScenario` here would repeat the
    // same "ex-VAT basis built from a VAT-inclusive number without ever
    // removing VAT" mistake this round corrects. Kept as its own variable,
    // not folded into `revenueScenario` above, precisely so
    // `quotationTotalScenario` (untouched) never double-counts
    // shipping/import tax.
    const revenueScenarioFull = round2(itemsExVat * k + shippingRevenueExVatTotal + finalizedTotals.passThroughImportTax);
    const profitQuotedScenario = round2(revenueScenarioFull - costQuotedTwo);
    const profitBankScenario = round2(revenueScenarioFull - costBankTwo);
    const marginQuotedScenario = revenueScenarioFull > 0 ? round1((profitQuotedScenario / revenueScenarioFull) * 100) : 0;
    const marginBankScenario = revenueScenarioFull > 0 ? round1((profitBankScenario / revenueScenarioFull) * 100) : 0;

    return {
      discountPercent,
      totalPriceIncVat,
      profit,
      profitExcelBasis,
      margin,
      quotationTotal: quotationTotalScenario,
      revenue: revenueScenarioFull,
      costQuoted: costQuotedTwo,
      costBank: costBankTwo,
      profitQuoted: profitQuotedScenario,
      profitBank: profitBankScenario,
      marginQuoted: marginQuotedScenario,
      marginBank: marginBankScenario,
    };
  });

  return {
    id: q.id,
    number: q.number,
    description: q.description,
    issueDate: q.issueDate,
    updatedAt: q.updatedAt ? bangkokDateOf(q.updatedAt) : null,
    status: q.status,
    workStatus: q.workStatus ?? null,
    statusDate,
    statusDateEstimated,
    totals: finalizedTotals,
    twoTotals,
    reconcile: { headerTotal: q.totalDue != null ? round2(q.totalDue) : null, computedIncVat: round2(computedIncVat), diff },
    discount,
    discountPercent: q.discountPercent,
    discountScenarios,
    profitExcelBasisQuoted,
    profitExcelBasisBank,
    groups,
  };
}

// claude_prompt.txt ("Cost & Profit report: list quotations of every
// status, count only accepted ones in all totals"): draft/rejected/
// expired now get an explicit branch (issueDate's own month) -- same
// result the old two-branch version produced for them by accident (via
// the sentAt-is-always-null fallback), made explicit rather than relying
// on that coincidence once there are real draft/rejected/expired rows.
function quotationMonth(q: RawQuotation): string {
  if (q.status === 'accepted') return q.acceptedAt ? bangkokMonthOf(q.acceptedAt) : q.issueDate.slice(0, 7);
  if (q.status === 'sent') return q.sentAt ? bangkokMonthOf(q.sentAt) : q.issueDate.slice(0, 7);
  return q.issueDate.slice(0, 7);
}

function bucketClientName(quotations: RawQuotation[]): string {
  const projectClient = quotations.find((q) => q.projectClientName)?.projectClientName;
  if (projectClient) return projectClient;

  const distinct = new Set(quotations.map((q) => q.clientName).filter((n): n is string => !!n));
  if (distinct.size === 0) return 'No client';
  if (distinct.size === 1) return [...distinct][0];
  return 'Various';
}

export function buildCostProfitReport(
  allQuotations: RawQuotation[],
  params: { month: string; statuses: QuotationStatusFilter[] },
): CostProfitReport {
  // claude_prompt.txt ("Cost & Profit report: list quotations of every
  // status, count only accepted ones in all totals"), decision 1: every
  // quotation of the month is LISTED regardless of status -- this filter
  // is unchanged in mechanism; the report page now passes all 5 statuses
  // (cost-profit.service.ts), so it lists everything, while a caller that
  // still passes a narrower `statuses` list keeps getting only those
  // (the `statuses` parameter itself still works for any such caller).
  const matching = allQuotations.filter(
    (q) => params.statuses.includes(q.status) && quotationMonth(q) === params.month,
  );

  const byProject = new Map<string, RawQuotation[]>();
  for (const q of matching) {
    const key = q.projectId ?? '__no_project__';
    const list = byProject.get(key) ?? [];
    list.push(q);
    byProject.set(key, list);
  }

  const grandTotals = emptyTotals();
  const grandTwoTotals = emptyTwoTotals();
  let grandExcelQuoted = 0;
  let grandExcelBank = 0;
  let grandAcceptedCount = 0;
  const projects: ReportProject[] = [];

  for (const [key, quotations] of byProject) {
    const reportQuotations = quotations
      .map(buildQuotation)
      .sort((a, b) => a.statusDate.localeCompare(b.statusDate));

    // claude_prompt.txt, decision 2: "Counted in aggregates = accepted
    // only" -- every quotation is still in `reportQuotations` (and so in
    // the API response's `quotations[]`) with its OWN figures untouched
    // (decision 3); only the project/grand totals/twoTotals/Excel-basis
    // sums below skip a non-accepted one.
    const acceptedQuotations = reportQuotations.filter((rq) => rq.status === 'accepted' && rq.workStatus !== 'cancelled');

    const projectTotals = emptyTotals();
    const projectTwoTotals = emptyTwoTotals();
    for (const rq of acceptedQuotations) {
      mergeTotals(projectTotals, rq.totals);
      mergeTwoTotals(projectTwoTotals, rq.twoTotals);
    }

    // claude_prompt.txt: "Project and grand totals: profitExcelBasis = sum
    // of the quotations' rounded values" -- a plain sum, not re-derived;
    // decision 2 explicitly includes "the Excel-basis fields" in the
    // accepted-only rule, so this sums `acceptedQuotations`, not every
    // quotation in the project.
    const projectExcelQuoted = round2(acceptedQuotations.reduce((sum, rq) => sum + rq.profitExcelBasisQuoted, 0));
    const projectExcelBank = round2(acceptedQuotations.reduce((sum, rq) => sum + rq.profitExcelBasisBank, 0));

    const hasAccepted = acceptedQuotations.length > 0;
    const finalizedProjectTotals = nullifyTotalsIfNoAccepted(finalizeTotals(projectTotals), hasAccepted);
    const finalizedProjectTwoTotals = nullifyTwoTotalsIfNoAccepted(finalizeTwoTotals(projectTwoTotals), hasAccepted);

    projects.push({
      projectId: key === '__no_project__' ? null : key,
      name: key === '__no_project__' ? 'No project' : (quotations[0].projectName ?? 'No project'),
      clientName: bucketClientName(quotations),
      totals: finalizedProjectTotals,
      twoTotals: finalizedProjectTwoTotals,
      profitExcelBasisQuoted: projectExcelQuoted,
      profitExcelBasisBank: projectExcelBank,
      quotations: reportQuotations,
    });

    // Grand level accumulates from each project's ALREADY-accepted-only,
    // already-finalized totals -- a project with zero accepted
    // quotations (nullified above) contributes 0 here, same "null
    // quotation contributes 0" rule mergeTotals/mergeTwoTotals already
    // use internally.
    mergeTotals(grandTotals, finalizedProjectTotals);
    mergeTwoTotals(grandTwoTotals, finalizedProjectTwoTotals);
    grandExcelQuoted = round2(grandExcelQuoted + projectExcelQuoted);
    grandExcelBank = round2(grandExcelBank + projectExcelBank);
    grandAcceptedCount += acceptedQuotations.length;
  }

  projects.sort((a, b) => a.name.localeCompare(b.name));

  const grandHasAccepted = grandAcceptedCount > 0;

  return {
    month: params.month,
    statuses: params.statuses,
    totals: nullifyTotalsIfNoAccepted(finalizeTotals(grandTotals), grandHasAccepted),
    twoTotals: nullifyTwoTotalsIfNoAccepted(finalizeTwoTotals(grandTwoTotals), grandHasAccepted),
    profitExcelBasisQuoted: grandExcelQuoted,
    profitExcelBasisBank: grandExcelBank,
    projects,
  };
}

// --- Monthly Dashboard aggregation (claude_prompt.txt, section 1.2) ---
// claude_prompt.txt ("Dashboard counts Accepted quotations only"): status
// is now Accepted only (was Accepted and Sent), cost on the quoted-rate
// basis -- fixed, no toggles. Month = the quotation's issue date -- a
// DIFFERENT month rule from the main report's `quotationMonth()` (which
// prefers accepted_at/sent_at, falling back to issue_date only when those
// are null). This endpoint always uses `issueDate`, never the status-change
// timestamp -- a separate bucketing function is required, not a shared one,
// to keep the two month-assignment rules from being confused.

export function shiftMonthKey(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function monthWindow(endMonth: string, count: number): string[] {
  const months: string[] = [];
  for (let i = count - 1; i >= 0; i--) months.push(shiftMonthKey(endMonth, -i));
  return months;
}

export type MonthlySummary = {
  month: string;
  quotationCount: number;
  revenue: number;
  cost: number;
  profit: number;
  margin: number | null;
};

export type MonthlyProjectSummary = {
  projectName: string;
  revenue: number;
  cost: number;
  profit: number;
  margin: number | null;
};

export type MonthlyCostProfitReport = {
  month: string;
  months: MonthlySummary[];
  averageMargin: number | null;
  previousMonthMargin: number | null;
  projects: MonthlyProjectSummary[];
};

function summarizeQuotations(quotations: RawQuotation[]): { revenue: number; cost: number; profit: number } {
  const built = quotations.map(buildQuotation);
  // claude_prompt.txt: revenue is now the stored total, nullable per
  // quotation -- a null one contributes 0 to this month's sum (same rule
  // as mergeTotals()), it isn't dropped from `quotationCount` above.
  const revenue = round2(built.reduce((sum, rq) => sum + (rq.totals.revenueIncVat ?? 0), 0));
  const cost = round2(built.reduce((sum, rq) => sum + rq.totals.costQuoted, 0));
  const profit = round2(built.reduce((sum, rq) => sum + (rq.totals.profitQuoted ?? 0), 0));
  return { revenue, cost, profit };
}

export function buildMonthlyCostProfitReport(
  allQuotations: RawQuotation[],
  params: { month: string; months: number },
): MonthlyCostProfitReport {
  // claude_prompt.txt ("Dashboard counts Accepted quotations only"): the
  // task's own scope section names only cost-profit.service.ts, but this
  // same status list is independently duplicated here (not a "formula" --
  // a status filter) and is the one the unit tests exercise directly
  // (they call this pure function, not the service/SQL layer). Left
  // unchanged, a synthetic Sent quotation in a test fixture could never be
  // proven excluded, which the task's own Verify section requires -- so
  // this constant had to change too; disclosed here and in PROGRESS_LOG.md.
  const statuses: QuotationStatusFilter[] = ['accepted'];
  const windowMonths = monthWindow(params.month, params.months);

  const byIssueMonth = new Map<string, RawQuotation[]>();
  for (const q of allQuotations) {
    if (!statuses.includes(q.status)) continue;
    if (q.workStatus === 'cancelled') continue;
    const im = q.issueDate.slice(0, 7);
    const list = byIssueMonth.get(im) ?? [];
    list.push(q);
    byIssueMonth.set(im, list);
  }

  const months: MonthlySummary[] = windowMonths.map((m) => {
    const qs = byIssueMonth.get(m) ?? [];
    const { revenue, cost, profit } = summarizeQuotations(qs);
    const margin = revenue > 0 ? round1((profit / revenue) * 100) : null;
    return { month: m, quotationCount: qs.length, revenue, cost, profit, margin };
  });

  const monthsWithQuotations = months.filter((m) => m.quotationCount > 0);
  const averageMargin = monthsWithQuotations.length
    ? round1(monthsWithQuotations.reduce((sum, m) => sum + (m.margin ?? 0), 0) / monthsWithQuotations.length)
    : null;

  // The previous month for the delta may fall OUTSIDE the fetched window
  // (e.g. `months=1`) -- computed independently from `byIssueMonth` rather
  // than looked up in `months`, so it's always correct regardless of window
  // size (the service layer fetches one extra month back for this reason).
  const previousMonthKey = shiftMonthKey(params.month, -1);
  const previousQs = byIssueMonth.get(previousMonthKey) ?? [];
  const previousMonthMargin =
    previousQs.length > 0
      ? (() => {
          const { revenue, profit } = summarizeQuotations(previousQs);
          return revenue > 0 ? round1((profit / revenue) * 100) : null;
        })()
      : null;

  const selectedQs = byIssueMonth.get(params.month) ?? [];
  const byProject = new Map<string, { revenue: number; cost: number; profit: number }>();
  for (const q of selectedQs) {
    const name = q.projectName ?? 'No project';
    const rq = buildQuotation(q);
    const entry = byProject.get(name) ?? { revenue: 0, cost: 0, profit: 0 };
    entry.revenue = round2(entry.revenue + (rq.totals.revenueIncVat ?? 0));
    entry.cost = round2(entry.cost + rq.totals.costQuoted);
    entry.profit = round2(entry.profit + (rq.totals.profitQuoted ?? 0));
    byProject.set(name, entry);
  }
  const projects: MonthlyProjectSummary[] = [...byProject.entries()]
    .map(([projectName, e]) => ({
      projectName,
      revenue: e.revenue,
      cost: e.cost,
      profit: e.profit,
      margin: e.revenue > 0 ? round1((e.profit / e.revenue) * 100) : null,
    }))
    .sort((a, b) => b.profit - a.profit);

  return { month: params.month, months, averageMargin, previousMonthMargin, projects };
}
