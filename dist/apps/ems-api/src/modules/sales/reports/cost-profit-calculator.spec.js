"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const cost_profit_calculator_1 = require("./cost-profit-calculator");
function baseGroup(overrides = {}) {
    return {
        id: 'g1',
        sourceName: 'Acme Supply',
        sourceType: 'import',
        country: 'USA',
        currency: 'USD',
        exchangeRate: 33.5,
        actualExchangeRate: 31.72,
        bufferPercent: 5.5,
        exchangeRateDate: '2026-10-14',
        shippingCost: 670,
        shippingCostFc: 20,
        transferFee: 1350,
        importTax: 2679,
        importTaxPercent: 15,
        containsStockItems: false,
        sortOrder: 0,
        parts: [],
        ...overrides,
    };
}
function baseQuotation(overrides = {}) {
    return {
        id: 'q1',
        number: 'QTM14102026001',
        status: 'accepted',
        projectId: null,
        projectName: null,
        clientName: 'Scratch Client',
        projectClientName: null,
        issueDate: '2026-10-14',
        sentAt: null,
        acceptedAt: new Date('2026-10-14T06:00:00Z'),
        discountAmount: 0,
        // claude_prompt.txt ("show the discount percentage..."): defaults to
        // null so tests that don't care about it don't need to set it; the
        // Lady Luck-equivalent fixture sets it explicitly to 10.
        discountPercent: null,
        ctlTotal: 0,
        // claude_prompt.txt (this round): "revenue = stored total" -- every
        // fixture below sets this explicitly to whatever it means to exercise
        // (matching the computed line sum, deliberately differing from it, or
        // null), never left to default.
        totalDue: 0,
        // claude_prompt.txt ("shipping price rule B"): defaults to 0 so tests
        // that don't care about shipping don't need to set it; tests that do
        // set it explicitly to whichever rule's sum they mean to exercise.
        shippingTotal: 0,
        partsSubtotal: 0,
        // claude_prompt.txt ("Cost & Profit report: export one quotation as
        // PDF"): defaults to null so tests that don't care about it don't need
        // to set it -- no test below exercises `description` specifically.
        description: null,
        // claude_prompt.txt ("Cost & Profit PDF: header date = the quotation's
        // updated date"): defaults to null so tests that don't care about it
        // don't need to set it -- no test below exercises `updatedAt` specifically.
        updatedAt: null,
        lines: [],
        groups: [],
        ...overrides,
    };
}
(0, node_test_1.test)('vector 1: full quotation A (servo, sensor, shipping, import tax, breaker, contactor) -- stored total MATCHES the computed line sum', () => {
    const group = baseGroup({ id: 'gA' });
    const quotation = baseQuotation({
        id: 'qA',
        groups: [group],
        // Stored total = partsSubtotal(21,070 inc VAT) + shippingTotal(2,070) + importTaxTotal(2,679) + ctlTotal(0) - discount(0) = 25,819 --
        // chosen to exactly match the computed line sum (reconcile.diff == 0),
        // so this vector's own profit numbers are the "clean" baseline; vector
        // 1b below deliberately mismatches the two.
        totalDue: 21070 + 2070 + 2679,
        // This quotation was "saved" under rule A (2,070 is rule A's customer
        // amount for this group) -- detectShippingRule() must pick A for it.
        shippingTotal: 2070,
        lines: [
            // stock
            { lineType: 'stock', description: 'Breaker 2P 16A', quantity: 5, unitPrice: 321, unit: 'pcs', unitCost: 210, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: null, sortOrder: 0, importTaxAmount: null },
            { lineType: 'stock', description: 'Contactor 3P 25A', quantity: 3, unitPrice: 535, unit: 'pcs', unitCost: null, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: null, sortOrder: 1, importTaxAmount: null },
            // external parts (unitCost = THB snapshot = FC * effective rate, as the frontend computes it)
            { lineType: 'external', description: 'Servo drive X1', quantity: 2, unitPrice: 3950, unit: 'pcs', unitCost: 3350, unitCostForeign: 100, markupPercent: 10, priceIncludesVat: true, externalGroupId: 'gA', sortOrder: 2, importTaxAmount: null },
            { lineType: 'external', description: 'Proximity sensor S2', quantity: 4, unitPrice: 2490, unit: 'pcs', unitCost: 1507.5, unitCostForeign: 45, markupPercent: 54, priceIncludesVat: true, externalGroupId: 'gA', sortOrder: 3, importTaxAmount: null },
            // stored shipping/import-tax rows exist only to mark presence -- unit_price=0 per schema comment, overridden by the group-derived figures
            { lineType: 'import_tax', description: 'Import Tax', quantity: 1, unitPrice: 2679, unit: null, unitCost: 2679, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gA', sortOrder: 4, importTaxAmount: null },
            { lineType: 'shipping', description: 'Estimated Shipping Cost', quantity: 1, unitPrice: 0, unit: null, unitCost: 670, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gA', sortOrder: 5, importTaxAmount: null },
        ],
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([quotation], { month: '2026-10', statuses: ['accepted'] });
    const q = report.projects[0].quotations[0];
    const lineByName = (n) => q.groups.flatMap((g) => g.lines).find((l) => l.name.startsWith(n));
    // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
    // the quotation TOTAL; profit and margin use revenue without VAT derived
    // from that TOTAL"), Change 1: revenueIncVat for a part/stock line is
    // back to qty x unit price inc. VAT -- the real line TOTAL (the v196/
    // v197 rounds had it as the markup-without-VAT basis instead; that is
    // now `revenueExVat`, Change 2, derived by removing VAT from THIS total,
    // not from cost x markup). Servo: 3950 x 2 = 7900. Sensor: 2490 x 4 =
    // 9960. revenueExVat: 7900 / 1.07 = 7383.18; 9960 / 1.07 = 9308.41.
    // costQuoted/costBank are untouched throughout (cost never depended on
    // the VAT basis).
    const servo = lineByName('Servo');
    strict_1.default.equal(servo.revenueIncVat, 7900);
    strict_1.default.equal(servo.revenueExVat, 7383.18);
    strict_1.default.equal(servo.costQuoted, 6700);
    strict_1.default.equal(servo.costBank, 6344);
    const sensor = lineByName('Proximity');
    strict_1.default.equal(sensor.revenueIncVat, 9960);
    strict_1.default.equal(sensor.revenueExVat, 9308.41);
    strict_1.default.equal(sensor.costQuoted, 6030);
    strict_1.default.equal(sensor.costBank, 5709.6);
    // Shipping/import-tax lines keep their own pre-existing revenue
    // definitions (customer price / lot tax amount) -- Change 1 only
    // touches part/stock lines, confirmed unaffected here. Shipping's
    // revenueExVat is shippingRevenueExVat()'s own figure (2,070 / 1.07);
    // import tax carries no VAT, so revenueExVat equals revenueIncVat.
    const shipping = lineByName('Shipping');
    strict_1.default.equal(shipping.unitPriceIncVat, 2070);
    strict_1.default.equal(shipping.revenueIncVat, 2070);
    strict_1.default.equal(shipping.revenueExVat, 1934.58);
    strict_1.default.equal(shipping.costQuoted, 2020);
    strict_1.default.equal((0, cost_profit_calculator_1.round2)(shipping.revenueIncVat - (shipping.costQuoted ?? 0)), 50);
    strict_1.default.equal(shipping.costBank, 1984.4);
    const importTax = lineByName('Import tax');
    strict_1.default.equal(importTax.revenueIncVat, 2679);
    strict_1.default.equal(importTax.revenueExVat, 2679);
    strict_1.default.equal(importTax.costQuoted, 2679);
    // Breaker: markupPercent null (irrelevant now -- revenueIncVat no longer
    // reads it at all) -- unit price 321 x qty 5 = 1,605. revenueExVat =
    // 1,605 / 1.07 = 1,500.00 exactly.
    const breaker = lineByName('Breaker');
    strict_1.default.equal(breaker.revenueIncVat, 1605);
    strict_1.default.equal(breaker.revenueExVat, 1500);
    strict_1.default.equal(breaker.costQuoted, 1050);
    strict_1.default.equal(breaker.importTaxAmount, null); // stock lines never carry import tax
    // Contactor: unitCost null (cost unknown) -- Change 1 means this no
    // longer matters for revenueIncVat/revenueExVat at all (back to the real
    // line total regardless of cost): 535 x 3 = 1,605, same as Breaker by
    // coincidence of this fixture; revenueExVat 1,500.00. Profit/Margin for
    // this line still independently show "--" via ItemRow's costKnown guard
    // -- confirmed by the frontend code, not re-tested here (this file only
    // exercises the backend).
    const contactor = lineByName('Contactor');
    strict_1.default.equal(contactor.revenueIncVat, 1605);
    strict_1.default.equal(contactor.revenueExVat, 1500);
    strict_1.default.equal(contactor.costKnown, false);
    strict_1.default.equal(contactor.costQuoted, null);
    strict_1.default.equal(servo.importTaxAmount, 1185); // fallback: 7,900 x 15%
    strict_1.default.equal(sensor.importTaxAmount, 1494); // fallback: 9,960 x 15%
    // claude_prompt.txt (this round): revenue = the stored total DIRECTLY (no
    // longer computed from lines at all) -- here it equals the line sum
    // (25,819) by construction. Cost is UNCHANGED from the prior round: items
    // (1,050 + 6,700 + 6,030 = 13,780, Contactor excluded -- no cost) +
    // shipping (2,020) + import tax (2,679) = 18,479.
    strict_1.default.equal(q.totals.revenueIncVat, 25819);
    strict_1.default.equal(q.totals.costQuoted, 18479);
    strict_1.default.equal(q.totals.costBank, 17767); // 13,103.60 (items) + 1,984.40 (shipping) + 2,679 (import tax)
    // profit = revenue - cost directly now -- NOT "costed lines only revenue
    // minus cost" (that whole concept, and `revenueCostedIncVat`, are gone):
    // 25,819 - 18,479 = 7,340 (prior round's value here was 5,735, derived
    // from the now-removed costed-revenue rule -- see report old -> new).
    strict_1.default.equal(q.totals.profitQuoted, 7340);
    strict_1.default.equal(q.totals.profitBank, 8052); // 25,819 - 17,767
    strict_1.default.equal((0, cost_profit_calculator_1.round1)((q.totals.profitQuoted / q.totals.revenueIncVat) * 100), 28.4);
    strict_1.default.equal(q.totals.passThroughImportTax, 2679);
    strict_1.default.deepEqual(q.totals.passThroughShipping, { cost: 2020, priceIncVat: 2070 });
    strict_1.default.equal(q.totals.linesWithoutCost, 1);
    strict_1.default.equal(q.totals.bufferGain, 676.4); // parts only, unchanged
    strict_1.default.equal((0, cost_profit_calculator_1.round2)(q.totals.costItemsQuoted - q.totals.costItemsBank), q.totals.bufferGain);
    strict_1.default.equal(q.reconcile.diff, 0); // unaffected -- stored total == computed line sum here
    // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
    // the quotation TOTAL..."): profitExcelBasis is unchanged in FORMULA
    // (itemsIncVat + shipping revenue - item cost - shipping cost); since
    // itemsIncVat reverts to VAT-inclusive (21,070 = 7,900 + 9,960 + 1,605 +
    // 1,605) this round, the number reverts too: profitExcelBasisQuoted =
    // 21,070 + 2,070 - 13,780 - 2,020 = 7,340; profitExcelBasisBank =
    // 21,070 + 2,070 - 13,103.6 - 1,984.4 = 8,052. (Verified against the
    // calculator's own output, not hand-derived alone.) Not named by this
    // round's task, so the formula itself is untouched -- only the value
    // moves, as a disclosed consequence.
    strict_1.default.equal(q.profitExcelBasisQuoted, 7340);
    strict_1.default.equal(q.profitExcelBasisBank, 8052);
    // claude_prompt.txt: with itemsIncVat VAT-inclusive again AND this
    // fixture's stored total exactly matching the computed line sum (by
    // construction), the pre-v196 "profit and profitExcelBasis coincide"
    // relationship is also back: profitExcelBasisQuoted (7,340) ==
    // q.totals.profitQuoted (7,340) exactly, confirmed below, not asserted
    // as an equality (kept as two independent numbers per the v196/v197
    // rounds' own choice not to re-couple them).
    // claude_prompt.txt: this table's rendered Cost/Profit/Margin columns
    // come from s.costQuoted/costBank/profitQuoted/profitBank/marginQuoted/
    // marginBank (see CostAndProfitPage.tsx), not the dead s.profit/
    // s.margin/s.profitExcelBasis fields this assertion checks -- still
    // computed (kept, "do not touch the discount calculation") but not
    // rendered anywhere (same "void excelBasis" situation as
    // profitExcelBasisQuoted/Bank above). Their values revert here too, as
    // itemsIncVat reverts -- verified against the calculator's own output.
    strict_1.default.equal(q.discountScenarios.length, 4);
    strict_1.default.deepEqual(q.discountScenarios.map((s) => ({ d: s.discountPercent, total: s.totalPriceIncVat, profit: s.profit, excel: s.profitExcelBasis, margin: s.margin })), [
        { d: 0, total: 23140, profit: 7340, excel: 7340, margin: 28.4 },
        { d: 10, total: 20826, profit: 5026, excel: 5026, margin: 21.4 },
        { d: 15, total: 19669, profit: 3869, excel: 3869, margin: 17.3 },
        { d: 20, total: 18512, profit: 2712, excel: 2712, margin: 12.8 },
    ]);
    // claude_prompt.txt ("Cost & Profit: both sides include shipping,
    // transfer fee and import tax"), Part B (v197, UNCHANGED by this round):
    // Cost is items + shipping (THB, incl. transfer fee) + import tax =
    // 13,780 + 2,020 + 2,679 = 18,479 quoted / 13,103.6 + 1,984.4 + 2,679 =
    // 17,767 bank (same every row, the discount only ever applies to the
    // goods price). claude_prompt.txt ("... line Revenue inc. VAT match the
    // quotation TOTAL..."), Change 2: Revenue is the WITHOUT-VAT goods
    // revenue (itemsExVat = 19,691.59) scaled by (1-d%), PLUS the unchanged
    // non-goods revenue (customer shipping ex-VAT 1,934.58 + import tax
    // 2,679 = 4,613.58 constant every row): 19,691.59*k + 4,613.58.
    strict_1.default.deepEqual(q.discountScenarios.map((s) => ({ d: s.discountPercent, revenue: s.revenue, costQuoted: s.costQuoted, costBank: s.costBank, profitQuoted: s.profitQuoted, profitBank: s.profitBank })), [
        { d: 0, revenue: 24305.17, costQuoted: 18479, costBank: 17767, profitQuoted: 5826.17, profitBank: 6538.17 },
        { d: 10, revenue: 22336.01, costQuoted: 18479, costBank: 17767, profitQuoted: 3857.01, profitBank: 4569.01 },
        { d: 15, revenue: 21351.43, costQuoted: 18479, costBank: 17767, profitQuoted: 2872.43, profitBank: 3584.43 },
        { d: 20, revenue: 20366.85, costQuoted: 18479, costBank: 17767, profitQuoted: 1887.85, profitBank: 2599.85 },
    ]);
    // claude_prompt.txt, Part B: the quotation-header stat cells read
    // q.twoTotals directly (CostAndProfitPage.tsx's twoTotalsForBasis()) --
    // same figures as the d=0 (no scenario discount) row above, since this
    // quotation itself carries no discount: Revenue 24,305.17 (goods ex-VAT
    // 19,691.59 + shipping ex-VAT 1,934.58 + import tax 2,679), Cost 18,479 /
    // 17,767 (unchanged from v197), Profit/Margin follow from those two
    // directly. "Required consistency" (this round's own rule): this equals
    // the discountScenarios d=0 row exactly, confirmed by the identical
    // numbers above.
    strict_1.default.deepEqual(q.twoTotals, {
        quotationTotal: 25819,
        revenue: 24305.17,
        costQuoted: 18479,
        costBank: 17767,
        profitQuoted: 5826.17,
        profitBank: 6538.17,
    });
    // No stored discount on this quotation -- discount cell shows "--".
    strict_1.default.equal(q.discount, null);
});
(0, node_test_1.test)('vector 1b: stored total DIFFERS from the computed line sum -- reconcile flags it, profit follows the stored total, profitExcelBasis does not move', () => {
    const group = baseGroup({ id: 'gA2' });
    const quotation = baseQuotation({
        id: 'qA2',
        groups: [group],
        totalDue: 25000, // deliberately NOT 25,819 -- a data-entry drift scenario
        shippingTotal: 2070,
        lines: [
            { lineType: 'stock', description: 'Breaker 2P 16A', quantity: 5, unitPrice: 321, unit: 'pcs', unitCost: 210, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: null, sortOrder: 0, importTaxAmount: null },
            { lineType: 'stock', description: 'Contactor 3P 25A', quantity: 3, unitPrice: 535, unit: 'pcs', unitCost: null, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: null, sortOrder: 1, importTaxAmount: null },
            { lineType: 'external', description: 'Servo drive X1', quantity: 2, unitPrice: 3950, unit: 'pcs', unitCost: 3350, unitCostForeign: 100, markupPercent: 10, priceIncludesVat: true, externalGroupId: 'gA2', sortOrder: 2, importTaxAmount: null },
            { lineType: 'external', description: 'Proximity sensor S2', quantity: 4, unitPrice: 2490, unit: 'pcs', unitCost: 1507.5, unitCostForeign: 45, markupPercent: 54, priceIncludesVat: true, externalGroupId: 'gA2', sortOrder: 3, importTaxAmount: null },
            { lineType: 'import_tax', description: 'Import Tax', quantity: 1, unitPrice: 2679, unit: null, unitCost: 2679, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gA2', sortOrder: 4, importTaxAmount: null },
            { lineType: 'shipping', description: 'Estimated Shipping Cost', quantity: 1, unitPrice: 0, unit: null, unitCost: 670, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gA2', sortOrder: 5, importTaxAmount: null },
        ],
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([quotation], { month: '2026-10', statuses: ['accepted'] });
    const q = report.projects[0].quotations[0];
    strict_1.default.equal(q.totals.revenueIncVat, 25000); // the stored total, verbatim
    strict_1.default.equal(q.totals.costQuoted, 18479); // cost unaffected by totalDue
    strict_1.default.equal(q.totals.profitQuoted, 6521); // 25,000 - 18,479
    strict_1.default.equal((0, cost_profit_calculator_1.round1)((q.totals.profitQuoted / q.totals.revenueIncVat) * 100), 26.1);
    strict_1.default.equal(q.reconcile.diff, 819); // computedIncVat(25,819) - totalDue(25,000) -- flagged, not hidden
    // profitExcelBasis/discountScenarios are computed purely from the lines --
    // completely unmoved by totalDue being "wrong". Same lines as vector 1
    // (only totalDue itself differs), so itemsIncVat is identical (21,070,
    // VAT-inclusive again this round) and this is the same value vector 1
    // asserts.
    strict_1.default.equal(q.profitExcelBasisQuoted, 7340);
    strict_1.default.equal(q.discountScenarios[0].profit, 7340);
});
(0, node_test_1.test)('vector 1c: NULL stored total -- exposed as null, excluded from sums, quotation still listed', () => {
    const group = baseGroup({ id: 'gA3' });
    const quotation = baseQuotation({
        id: 'qA3',
        groups: [group],
        totalDue: null,
        shippingTotal: 2070,
        discountAmount: null,
        lines: [
            { lineType: 'external', description: 'Servo drive X1', quantity: 2, unitPrice: 3950, unit: 'pcs', unitCost: 3350, unitCostForeign: 100, markupPercent: 10, priceIncludesVat: true, externalGroupId: 'gA3', sortOrder: 0, importTaxAmount: null },
            { lineType: 'shipping', description: 'Estimated Shipping Cost', quantity: 1, unitPrice: 0, unit: null, unitCost: 670, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gA3', sortOrder: 1, importTaxAmount: null },
        ],
    });
    const other = baseQuotation({
        id: 'qOther',
        totalDue: 1000,
        lines: [{ lineType: 'stock', description: 'Widget', quantity: 1, unitPrice: 1000, unit: 'pcs', unitCost: 400, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: null, sortOrder: 0, importTaxAmount: null }],
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([quotation, other], { month: '2026-10', statuses: ['accepted'] });
    const nullQ = report.projects[0].quotations.find((q) => q.id === 'qA3');
    strict_1.default.equal(nullQ.totals.revenueIncVat, null);
    strict_1.default.equal(nullQ.totals.profitQuoted, null);
    strict_1.default.equal(nullQ.totals.profitBank, null);
    strict_1.default.equal(nullQ.reconcile.headerTotal, null);
    strict_1.default.equal(nullQ.reconcile.diff, null); // nothing to reconcile against
    strict_1.default.equal(nullQ.discount, null); // discountAmount also null -- "--" cell
    // Still listed (not dropped), with a real cost figure of its own.
    strict_1.default.equal(report.projects[0].quotations.length, 2);
    strict_1.default.ok(nullQ.totals.costQuoted > 0);
    // Excluded from sums: project revenue = 1,000 (the OTHER quotation only),
    // not NaN/null, and not 0 (which would be wrong if the null one were
    // counted as a real zero-revenue quotation instead of "no data"). Cost is
    // NOT excluded, though -- claude_prompt.txt: "cost = Σ cost" with no
    // equivalent carve-out -- so the null quotation's own real cost (8,720:
    // Servo 6,700 + shipping cost 2,020) still pulls the project's profit
    // down, a disclosed consequence of the task's own formula, not a bug.
    strict_1.default.equal(report.totals.revenueIncVat, 1000);
    strict_1.default.equal(report.totals.costQuoted, 9120); // 400 (other) + 8,720 (the null-revenue quotation's own cost)
    strict_1.default.equal(report.totals.profitQuoted, -8120); // 1,000 - 9,120
});
(0, node_test_1.test)('real-data vector: EUR "Whisper Power" + SGD "Fischer Panda" synthetic lot, same project -- stored totals match the computed sums (claude_prompt.txt section 3, "for comparison")', () => {
    const whisperPower = baseGroup({
        id: 'gWhisper',
        sourceName: 'Whisper Power',
        currency: 'EUR',
        exchangeRate: 38.2103,
        actualExchangeRate: 38.10625,
        shippingCost: (0, cost_profit_calculator_1.round2)(125 * 38.2103), // 4,776.29
        shippingCostFc: 125,
        transferFee: 1750,
        importTax: 3055.5,
        importTaxPercent: null,
    });
    const eurQuotation = baseQuotation({
        id: 'qEur',
        number: 'QTS14102026001',
        projectId: 'pX',
        projectName: 'Blue Dragonfly',
        groups: [whisperPower],
        totalDue: 30295.5, // matches the computed line sum -- confirmed live (see PROGRESS_LOG.md item 6): this quotation's real stored total is exactly 30,295.50
        shippingTotal: 6870,
        lines: [
            { lineType: 'external', description: 'Whisper Power part', quantity: 1, unitPrice: 20370, unit: 'pcs', unitCost: (0, cost_profit_calculator_1.round2)(249 * 38.2103), unitCostForeign: 249, markupPercent: 100, priceIncludesVat: true, externalGroupId: 'gWhisper', sortOrder: 0, importTaxAmount: 3055.5 },
            { lineType: 'import_tax', description: 'Import Tax', quantity: 1, unitPrice: 3055.5, unit: null, unitCost: 3055.5, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gWhisper', sortOrder: 1, importTaxAmount: null },
            { lineType: 'shipping', description: 'Estimated Shipping Cost', quantity: 1, unitPrice: 0, unit: null, unitCost: (0, cost_profit_calculator_1.round2)(125 * 38.2103), unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gWhisper', sortOrder: 2, importTaxAmount: null },
        ],
    });
    // claude_prompt.txt section 3's own illustrative figures for "QTM14102026001
    // (SGD)" -- NOT a real live row (see PROGRESS_LOG.md item 6: the real
    // Fischer Panda SGD lot live belongs to a DIFFERENT, discounted quotation,
    // "Lady Luck" -- covered in its own real-data vector below with its
    // actual numbers). Used here purely as a synthetic fixture, stored total
    // again set to match the computed sum so this vector demonstrates the
    // "normal" case cleanly.
    const fischerPanda = baseGroup({
        id: 'gFischer',
        sourceName: 'Fischer Panda',
        currency: 'SGD',
        exchangeRate: 28.1514,
        actualExchangeRate: 26.683791,
        shippingCost: (0, cost_profit_calculator_1.round2)(150 * 28.1514), // 4,222.71
        shippingCostFc: 150,
        transferFee: 1350,
        importTax: 6301.5,
        importTaxPercent: null,
    });
    const sgdQuotation = baseQuotation({
        id: 'qSgd',
        number: 'QTM14102026001',
        projectId: 'pX',
        projectName: 'Blue Dragonfly',
        groups: [fischerPanda],
        totalDue: 54181.5,
        shippingTotal: 5870,
        lines: [
            { lineType: 'external', description: 'Fischer Panda part a', quantity: 4, unitPrice: 2770, unit: 'pcs', unitCost: (0, cost_profit_calculator_1.round2)(59.69 * 28.1514), unitCostForeign: 59.69, markupPercent: 54, priceIncludesVat: true, externalGroupId: 'gFischer', sortOrder: 0, importTaxAmount: 1662 },
            { lineType: 'external', description: 'Fischer Panda part b', quantity: 3, unitPrice: 2330, unit: 'pcs', unitCost: (0, cost_profit_calculator_1.round2)(50.16 * 28.1514), unitCostForeign: 50.16, markupPercent: 54, priceIncludesVat: true, externalGroupId: 'gFischer', sortOrder: 1, importTaxAmount: 1048.5 },
            { lineType: 'external', description: 'Fischer Panda part c', quantity: 1, unitPrice: 23940, unit: 'pcs', unitCost: (0, cost_profit_calculator_1.round2)(516 * 28.1514), unitCostForeign: 516, markupPercent: 54, priceIncludesVat: true, externalGroupId: 'gFischer', sortOrder: 2, importTaxAmount: 3591 },
            { lineType: 'import_tax', description: 'Import Tax', quantity: 1, unitPrice: 6301.5, unit: null, unitCost: 6301.5, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gFischer', sortOrder: 3, importTaxAmount: null },
            { lineType: 'shipping', description: 'Estimated Shipping Cost', quantity: 1, unitPrice: 0, unit: null, unitCost: (0, cost_profit_calculator_1.round2)(150 * 28.1514), unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gFischer', sortOrder: 4, importTaxAmount: null },
        ],
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([eurQuotation, sgdQuotation], { month: '2026-10', statuses: ['accepted'] });
    const project = report.projects[0];
    const eur = project.quotations.find((q) => q.id === 'qEur');
    const sgd = project.quotations.find((q) => q.id === 'qSgd');
    // claude_prompt.txt ("... margin/cost calculation" round): totals.* is
    // the untouched OLD (stored-total) system -- unaffected by Changes 1/2,
    // still exactly what it was.
    strict_1.default.equal(eur.totals.costQuoted, 19096.15);
    strict_1.default.equal(sgd.totals.costQuoted, 37357.98);
    strict_1.default.equal(eur.totals.revenueIncVat, 30295.5);
    strict_1.default.equal(eur.totals.profitQuoted, 11199.35);
    strict_1.default.equal(sgd.totals.revenueIncVat, 54181.5);
    strict_1.default.equal(sgd.totals.profitQuoted, 16823.52);
    // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
    // the quotation TOTAL..."): profitExcelBasis's FORMULA is unchanged, but
    // itemsIncVat reverts to VAT-inclusive this round, so the value reverts
    // too. EUR's one line: revenueIncVat = 20,370 (unit price x qty, the
    // real line TOTAL); profitExcelBasisQuoted = 20,370 + shipping(6,870) -
    // item cost(9,514.36) - shipping cost(6,526.29) = 11,199.35. SGD:
    // itemsIncVat 42,010 + shipping 5,870 - item cost 25,483.77 - shipping
    // cost 5,572.71 = 16,823.52. Both now exactly equal this quotation's own
    // totals.profitQuoted above (the pre-v196 "profit == profitExcelBasis
    // when totalDue matches the line sum" coincidence is back, since both
    // fixtures are constructed that way) -- verified against the
    // calculator's own output, not hand-derived alone.
    strict_1.default.equal(eur.profitExcelBasisQuoted, 11199.35);
    strict_1.default.equal(sgd.profitExcelBasisQuoted, 16823.52);
    // Shipping row profits -- unaffected by Change 1 (shipping lines keep
    // their own revenue definition) -- "QTS +343.71, QTM +297.29", unchanged.
    const eurShipping = eur.groups[0].lines.find((l) => l.kind === 'shipping');
    strict_1.default.equal((0, cost_profit_calculator_1.round2)(eurShipping.revenueIncVat - (eurShipping.costQuoted ?? 0)), 343.71);
    const sgdShipping = sgd.groups[0].lines.find((l) => l.kind === 'shipping');
    strict_1.default.equal((0, cost_profit_calculator_1.round2)(sgdShipping.revenueIncVat - (sgdShipping.costQuoted ?? 0)), 297.29);
    // Project total: the OLD totals.* system is still the plain sum of the
    // two stored totals -- unaffected by Changes 1/2, same as before.
    strict_1.default.equal(project.totals.revenueIncVat, 84477);
    strict_1.default.equal(project.totals.profitQuoted, 28022.87);
    // project.profitExcelBasisQuoted is still a plain sum of the quotations'
    // OWN profitExcelBasisQuoted (that summing logic is unchanged) -- the
    // summed values themselves revert this round: 11,199.35 + 16,823.52 =
    // 28,022.87, the same number as project.totals.profitQuoted above
    // (coincidental, per the same reasoning as the per-quotation values).
    strict_1.default.equal(project.profitExcelBasisQuoted, 28022.87);
    // claude_prompt.txt ("Cost & Profit: both sides include shipping,
    // transfer fee and import tax"), Part B (v197, Cost UNCHANGED by this
    // round) -- Cost = 9,514.36 (item) + 6,526.29 (shipping incl. 1,750
    // transfer fee) + 3,055.5 (import tax) = 19,096.15 quoted / 9,488.46 +
    // 6,513.28 + 3,055.5 = 19,057.24 bank. claude_prompt.txt ("... line
    // Revenue inc. VAT match the quotation TOTAL..."), Change 2: Revenue is
    // now the line's real TOTAL (20,370) with VAT removed (20,370 / 1.07 =
    // 19,037.38) + 6,420.56 (customer shipping ex-VAT, 6,870 / 1.07) +
    // 3,055.5 (import tax) = 28,513.44 -- NOT 19,028.72 (the old, v196/v197
    // markup-price-without-VAT basis, cost x (1 + markup) = 9,514.36 x 2,
    // which this round stops using for revenue).
    strict_1.default.deepEqual(eur.twoTotals, {
        quotationTotal: 30295.5,
        revenue: 28513.44,
        costQuoted: 19096.15,
        costBank: 19057.24,
        profitQuoted: 9417.29,
        profitBank: 9456.2,
    });
    // discountScenarios: the dead profit/total fields (not rendered, see
    // CostAndProfitPage.tsx's `void excelBasis` and the Cost column's own
    // s.costQuoted/profitQuoted usage) revert as itemsIncVat reverts to
    // VAT-inclusive -- verified against the calculator's own output.
    strict_1.default.deepEqual(eur.discountScenarios.map((s) => ({ d: s.discountPercent, total: s.totalPriceIncVat, profit: s.profit })), [
        { d: 0, total: 27240, profit: 11199.35 },
        { d: 10, total: 24516, profit: 8475.35 },
        { d: 15, total: 23154, profit: 7113.35 },
        { d: 20, total: 21792, profit: 5751.35 },
    ]);
    // claude_prompt.txt, Part B: the live-rendered Cost column (costQuoted/
    // costBank, read by CostAndProfitPage.tsx's discount table) is constant
    // across every row -- EUR's full twoTotals Cost (19,096.15/19,057.24),
    // same figure every row now that shipping/import tax are part of it.
    strict_1.default.deepEqual(eur.discountScenarios.map((s) => ({ d: s.discountPercent, costQuoted: s.costQuoted, costBank: s.costBank })), [
        { d: 0, costQuoted: 19096.15, costBank: 19057.24 },
        { d: 10, costQuoted: 19096.15, costBank: 19057.24 },
        { d: 15, costQuoted: 19096.15, costBank: 19057.24 },
        { d: 20, costQuoted: 19096.15, costBank: 19057.24 },
    ]);
});
(0, node_test_1.test)('real-data vector: QTM14102026003 "Teddy Bear FP41" (project Fontain Pajot) -- 10-item THB lot, stored total matches the computed sum', () => {
    const parts = [
        ['SHANGHAI YOULONG, MODEL KHY 6 ISO', 1, 49000, 80743],
        ['Hydrostatic Release Unit (HRU)', 1, 4000, 6592],
        ['SP-1-088 CRADLE FOR LIFERAFT (JSF-D)', 1, 5600, 9228],
        ['FIRE EXTINGUISHER -(EED-1) 1.0kg', 6, 3000, 4944],
        ['Fire Blanket China 47x71', 2, 1700, 2802],
        ['Fire Bucket (Steel) Red 6 lit', 2, 600, 989],
        ['FIRE EXISTINGUISHER BOX-(EED-4N) 4.0kg', 2, 4000, 6592],
        ['HEAT DETECTOR - CL 181', 4, 3000, 4944],
        ['PHOTOELECTRIC SMOKE DETECTOR - CL 180', 1, 3000, 4944],
        ['MY 400, 4 in 1 gas detector', 1, 25000, 41195],
    ];
    const group = baseGroup({
        id: 'gAMR', sourceName: 'AMR', sourceType: 'local_supplier', country: 'Thailand', currency: 'THB',
        exchangeRate: 1, actualExchangeRate: 1, bufferPercent: 5.5,
        shippingCostFc: 4500, shippingCost: 4500, transferFee: 0,
        importTax: 0, importTaxPercent: null,
    });
    const quotation = baseQuotation({
        id: 'qTeddyBear',
        number: 'QTM14102026003',
        projectName: 'Fontain Pajot (FP41)',
        clientName: 'Teddy Bear (FP41)',
        groups: [group],
        // Confirmed live (PROGRESS_LOG.md item 6): the real stored total is
        // exactly 217,723.00, matching the computed sum (diff 0).
        totalDue: 217723,
        shippingTotal: 4815,
        lines: [
            ...parts.map(([name, qty, cost, price], i) => ({
                lineType: 'external', description: name, quantity: qty, unitPrice: price, unit: 'pcs',
                unitCost: cost, unitCostForeign: cost, markupPercent: 54, priceIncludesVat: true,
                externalGroupId: 'gAMR', sortOrder: i, importTaxAmount: null,
            })),
            { lineType: 'shipping', description: 'Estimated Shipping Cost', quantity: 1, unitPrice: 0, unit: null, unitCost: 4500, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gAMR', sortOrder: 10, importTaxAmount: null },
        ],
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([quotation], { month: '2026-10', statuses: ['accepted'] });
    const q = report.projects[0].quotations[0];
    strict_1.default.equal(q.totals.revenueIncVat, 217723);
    strict_1.default.equal(q.totals.costQuoted, 133700);
    strict_1.default.equal(q.totals.profitQuoted, 84023);
    strict_1.default.equal((0, cost_profit_calculator_1.round1)((q.totals.profitQuoted / q.totals.revenueIncVat) * 100), 38.6);
    const shipping = q.groups[0].lines.find((l) => l.kind === 'shipping');
    strict_1.default.equal((0, cost_profit_calculator_1.round2)(shipping.revenueIncVat - (shipping.costQuoted ?? 0)), 315); // claude_prompt.txt: "Teddy Bear +315.00"
    // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
    // the quotation TOTAL..."): itemsIncVat reverts to the real VAT-inclusive
    // stored-price sum, 212,908 (= totalDue 217,723 - shippingTotal 4,815,
    // confirmed live, no import tax/discount here). profitExcelBasisQuoted =
    // 212,908 + 4,815 (shipping revenue) - 129,200 (item cost) - 4,500
    // (shipping cost) = 84,023 -- back to its pre-v196 value, which also
    // coincides with totals.profitQuoted above (this fixture's stored total
    // exactly matches the computed line sum, same pattern as the other
    // vectors above).
    strict_1.default.equal(q.profitExcelBasisQuoted, 84023);
    // claude_prompt.txt ("Cost & Profit: both sides include shipping,
    // transfer fee and import tax"), Part B (Cost UNCHANGED by this round):
    // Cost = 129,200 (items) + 4,500 (shipping, transfer fee 0, no import tax
    // here) = 133,700. claude_prompt.txt ("... line Revenue inc. VAT match
    // the quotation TOTAL..."), Change 2: Revenue = 212,908 (goods TOTAL inc.
    // VAT) with VAT removed (NOT the old 198,968 markup-price-without-VAT
    // basis) + 4,500 (customer shipping ex-VAT, 4,815 / 1.07 = 4,500 exactly
    // here) -- verified against the calculator's own output below (10 lines
    // each individually rounded before summing, per Change 2's own wording,
    // so not hand-derived from a single 212,908 / 1.07 division alone).
    strict_1.default.deepEqual(q.twoTotals, {
        quotationTotal: 217723,
        revenue: 203479.44,
        costQuoted: 133700,
        costBank: 133700, // THB local supplier, rate 1 -- quoted and bank coincide
        profitQuoted: 69779.44,
        profitBank: 69779.44,
    });
    strict_1.default.equal(q.discount, null); // no discount on this quotation, confirmed live
});
(0, node_test_1.test)('real-data vector: Lady Luck (project Lady Luck, client Mr.Bob) -- REAL live numbers (read-only, confirmed in PROGRESS_LOG.md item 6), 10% discount, bank rate missing, 9 zero-priced package lines', () => {
    // claude_prompt.txt: "Lady Luck (QTM14102026002, discount 10%, import tax
    // 350,234.00, shipping cost 16,750)" -- this is the REAL quotation's real
    // data (confirmed live: it is the one actually using the "Fischer Panda"
    // SGD source/supplier name, NOT the synthetic SGD vector above, which is
    // a different, non-existent quotation the task's own section 3 table
    // describes "for comparison only").
    const group = baseGroup({
        id: 'gLadyLuck', sourceName: 'Fischer Panda', country: 'Singapore', currency: 'SGD',
        exchangeRate: 28, actualExchangeRate: null, bufferPercent: 5.5, exchangeRateDate: '2026-10-14',
        shippingCost: 15400, shippingCostFc: 550, transferFee: 1350, importTax: 350234, importTaxPercent: null,
    });
    const zeroLines = [
        '2 x Electric motor 48V 10kW 1200rpm', '2 x V EasyBox Water 48V 10kW V2.0', '2 x Keel cooling 48V / 288V SH 1 engine',
        '2 x cable Easy-Box switch', '2 x cable Easy-Box Display-GD2', '1 x Joystick Single Chrome (Morse)',
        '30m x Single wire heat resistant up to 145° 50.0mm² black', '2 xHolding tube electric motor A50', '2 x Control unit GD2 EasyBox',
    ];
    const quotation = baseQuotation({
        id: 'qLadyLuck',
        number: 'QTM14102026002',
        projectName: 'Lady Luck',
        clientName: 'Mr.Bob',
        discountAmount: 175117,
        discountPercent: 10, // claude_prompt.txt ("show the discount percentage..."): discount_value, read as-is
        partsSubtotal: 1751170,
        totalDue: 1944117, // confirmed live: exactly matches the computed sum (diff 0)
        shippingTotal: 17830,
        groups: [group],
        lines: [
            { lineType: 'external', description: '2x10kW 1200rpm POD system', quantity: 1, unitPrice: 1751170, unit: 'pcs', unitCost: 1258921.72, unitCostForeign: 44961.49, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gLadyLuck', sortOrder: 0, importTaxAmount: null },
            ...zeroLines.map((name, i) => ({
                lineType: 'external', description: name, quantity: 1, unitPrice: 0, unit: 'pcs',
                unitCost: 0, unitCostForeign: 0, markupPercent: null, priceIncludesVat: true,
                externalGroupId: 'gLadyLuck', sortOrder: i + 1, importTaxAmount: null,
            })),
            { lineType: 'import_tax', description: 'Import Tax', quantity: 1, unitPrice: 350234, unit: null, unitCost: 350234, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gLadyLuck', sortOrder: 10, importTaxAmount: null },
            { lineType: 'shipping', description: 'Estimated Shipping Cost (From Singapore)', quantity: 1, unitPrice: 0, unit: null, unitCost: 15400, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gLadyLuck', sortOrder: 11, importTaxAmount: null },
        ],
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([quotation], { month: '2026-10', statuses: ['accepted'] });
    const q = report.projects[0].quotations[0];
    strict_1.default.deepEqual(q.discount, { amountIncVat: 175117, percentOfPartsSubtotal: 10 });
    // claude_prompt.txt ("show the discount percentage..."): pass-through of
    // the stored discount_value, read as-is -- happens to equal
    // discount.percentOfPartsSubtotal here (both are 10 for this real
    // quotation), but the two are computed completely independently (one is
    // stored, the other derived from discount_amount/parts_subtotal) and are
    // never the same field.
    strict_1.default.equal(q.discountPercent, 10);
    strict_1.default.equal(q.totals.revenueIncVat, 1944117);
    // cost = items (1,258,921.72, the 9 zero lines contribute 0) + shipping
    // (15,400 + 1,350 = 16,750, matching the task's own "shipping cost
    // 16,750") + import tax (350,234) = 1,625,905.72.
    strict_1.default.equal(q.totals.costQuoted, 1625905.72);
    strict_1.default.equal(q.totals.profitQuoted, 318211.28); // 1,944,117 - 1,625,905.72
    strict_1.default.equal((0, cost_profit_calculator_1.round1)((q.totals.profitQuoted / q.totals.revenueIncVat) * 100), 16.4);
    // bank rate missing on this group -- costBank falls back to costQuoted,
    // bufferGain 0 (no buffer to show without a real bank rate).
    strict_1.default.equal(q.totals.costBank, q.totals.costQuoted);
    strict_1.default.equal(q.totals.bufferGain, 0);
    strict_1.default.ok(q.groups.find((g) => g.kind === 'external').bankRateMissing);
    // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
    // the quotation TOTAL..."): itemsIncVat reverts to the real VAT-inclusive
    // line TOTAL -- 1,751,170 (the one real line's unit price x qty; the 9
    // zero-priced lines contribute 0 either way; markupPercent is no longer
    // read for this at all). profitExcelBasisQuoted = 1,751,170 + shipping
    // revenue(17,830) - itemsCost(1,258,921.72) - shipping cost(16,750) =
    // 493,328.28 -- back to its pre-v196 value. Bank basis is identical here
    // (bank rate missing -> falls back to quoted throughout, same as
    // totals.costBank above).
    strict_1.default.equal(q.profitExcelBasisQuoted, 493328.28);
    strict_1.default.equal(q.profitExcelBasisBank, 493328.28);
    // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
    // the quotation TOTAL; profit and margin use revenue without VAT derived
    // from that TOTAL"), Change 2 -- this is the real-data case the task's
    // own correction targets: v196/v197 computed `itemsIncVat - discountAmount`
    // where `itemsIncVat` was ALREADY ex-VAT (the markup-price-without-VAT
    // basis), i.e. exactly "an ex-VAT revenue minus a VAT-inclusive discount
    // amount" -- the bug this round fixes. Corrected: goods revenue without
    // VAT after discount = (1,751,170 - 175,117) / 1.07 = 1,472,946.73 (NOT
    // itemsExVat x (1-10%) computed any other way -- though they coincide
    // here since this quotation's stored discount is exactly 10% of
    // itemsIncVat). Revenue = 1,472,946.73 + 16,663.55 (customer shipping
    // ex-VAT, 17,830 / 1.07) + 350,234 (import tax) = 1,839,844.28. Cost =
    // 1,258,921.72 (item) + 16,750 (shipping incl. 1,350 transfer fee) +
    // 350,234 (import tax) = 1,625,905.72 (quoted and bank identical -- bank
    // rate missing, same fallback as totals.costBank above).
    //
    // This quotation now shows a REAL PROFIT of +213,938.56 (margin ~11.6%),
    // not the loss v196/v197 reported (-175,117, then -175,203.45) -- the
    // "loss" was the VAT-handling bug itself, not a real finding about this
    // quotation. Verified by hand (shown above) and against the calculator's
    // own output; reported here as the concrete real-data illustration of
    // what this round corrects.
    strict_1.default.deepEqual(q.twoTotals, {
        quotationTotal: 1944117,
        revenue: 1839844.28,
        costQuoted: 1625905.72,
        costBank: 1625905.72,
        profitQuoted: 213938.56,
        profitBank: 213938.56,
    });
});
(0, node_test_1.test)('vector 2: THB local-supplier group, unit 791 x10 -- revenue now the stored total, not the line sum', () => {
    const quotation = baseQuotation({
        groups: [baseGroup({ id: 'gTHB', currency: 'THB', actualExchangeRate: 1, shippingCostFc: null, shippingCost: 0, importTax: 0 })],
        totalDue: 7910,
        lines: [
            { lineType: 'external', description: 'Local part', quantity: 10, unitPrice: 791, unit: 'pcs', unitCost: 480, unitCostForeign: 480, markupPercent: 54, priceIncludesVat: true, externalGroupId: 'gTHB', sortOrder: 0, importTaxAmount: null },
        ],
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([quotation], { month: '2026-10', statuses: ['accepted'] });
    const q = report.projects[0].quotations[0];
    const line = q.groups[0].lines[0];
    // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
    // the quotation TOTAL..."): per-line revenueIncVat is back to the real
    // line TOTAL -- 791 x 10 = 7,910 (the v196/v197 rounds had this as
    // markup-without-VAT: 480 x 1.54 = 739.2/unit x 10 = 7,392; no longer).
    // revenueExVat = 7,910 / 1.07 = 7,392.52 -- note this is close to but NOT
    // the same as the old 7,392 markup-basis figure; a coincidence of this
    // fixture's numbers, not an equivalence (cost x markup and TOTAL/VAT are
    // two genuinely different formulas, see the task's own 32,180/54%
    // example where they diverge by more). Cost unaffected.
    strict_1.default.equal(line.revenueIncVat, 7910);
    strict_1.default.equal(line.revenueExVat, 7392.52);
    strict_1.default.equal(line.costQuoted, 4800);
    strict_1.default.equal(line.costBank, 4800);
    // Quotation-level totals.* (the OLD, stored-total system) is unaffected
    // by Changes 1/2 -- still the stored total, same as before.
    strict_1.default.equal(q.totals.revenueIncVat, 7910);
    strict_1.default.equal(q.totals.profitQuoted, 3110);
});
(0, node_test_1.test)('vector 3: EUR group shipping, rate 39.4, fee 1750 -> customer 2180', () => {
    const group = baseGroup({
        id: 'gEUR',
        currency: 'EUR',
        exchangeRate: 39.4,
        actualExchangeRate: 37.35,
        shippingCostFc: 10,
        shippingCost: (0, cost_profit_calculator_1.round2)(10 * 39.4),
        transferFee: 1750,
        importTax: 0,
    });
    const quotation = baseQuotation({
        groups: [group],
        totalDue: 23270, // 3 x 7,090 + 2,180 shipping (illustrative, matches the line sum)
        shippingTotal: 2180, // rule A's amount -- saved under A
        lines: [
            { lineType: 'external', description: 'EUR part', quantity: 3, unitPrice: 7090, unit: 'pcs', unitCost: (0, cost_profit_calculator_1.round2)(120 * 39.4), unitCostForeign: 120, markupPercent: 40, priceIncludesVat: true, externalGroupId: 'gEUR', sortOrder: 0, importTaxAmount: null },
            { lineType: 'shipping', description: 'Estimated Shipping Cost', quantity: 1, unitPrice: 0, unit: null, unitCost: group.shippingCost, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gEUR', sortOrder: 1, importTaxAmount: null },
        ],
    });
    const resultA = (0, cost_profit_calculator_1.shippingRevenueExVat)(group, 'A');
    strict_1.default.equal(resultA.customerAmount, 2180);
    // claude_prompt.txt ("shipping price rule B"): same group, rule B -> 2,300
    // (2,144 x 1.07 = 2,294.08, rounded up to the next 10).
    const resultB = (0, cost_profit_calculator_1.shippingRevenueExVat)(group, 'B');
    strict_1.default.equal(resultB.customerAmount, 2300);
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([quotation], { month: '2026-10', statuses: ['accepted'] });
    const groupOut = report.projects[0].quotations[0].groups[0];
    const partLine = groupOut.lines[0];
    // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
    // the quotation TOTAL..."): revenueIncVat is back to the real line TOTAL
    // -- unit price 7,090 x qty 3 = 21,270 (the v196/v197 rounds had this as
    // the markup-without-VAT basis, cost 4,728 x 1.40 = 6,619.20/unit x 3 =
    // 19,857.60; no longer).
    strict_1.default.equal(partLine.revenueIncVat, 21270);
    // detectShippingRule picked A (matches the stored 2,180) -- the rendered
    // shipping line must show rule A's amount, not B's.
    const shippingLine = groupOut.lines.find((l) => l.kind === 'shipping');
    strict_1.default.equal(shippingLine.unitPriceIncVat, 2180);
    strict_1.default.equal(shippingLine.revenueIncVat, 2180);
});
(0, node_test_1.test)('vector 4: discount and CTL lines -- never touch revenue (revenue is the stored total regardless)', () => {
    const quotation = baseQuotation({
        discountAmount: 500,
        ctlTotal: 1070,
        totalDue: 2500, // arbitrary stored total -- unrelated to ctl/discount math now
        partsSubtotal: 5000,
        lines: [],
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([quotation], { month: '2026-10', statuses: ['accepted'] });
    const q = report.projects[0].quotations[0];
    const otherGroup = q.groups.find((g) => g.kind === 'other');
    const discountLine = otherGroup.lines.find((l) => l.kind === 'discount');
    const ctlLine = otherGroup.lines.find((l) => l.kind === 'ctl');
    strict_1.default.equal(discountLine.revenueIncVat, -500); // display only
    strict_1.default.equal(ctlLine.revenueIncVat, 1070); // display only
    strict_1.default.equal(ctlLine.costKnown, false);
    // reconcile still includes ctl/discount in its own independent sum,
    // unaffected by this round -- 1,070 - 500 = 570, vs. the stored 2,500.
    strict_1.default.equal(q.reconcile.diff, (0, cost_profit_calculator_1.round2)(570 - 2500));
    strict_1.default.deepEqual(q.discount, { amountIncVat: 500, percentOfPartsSubtotal: 10 });
    // claude_prompt.txt: revenue = stored total directly -- 2,500, NOT
    // affected by ctl_total/discount_amount at all (no lines, no cost).
    strict_1.default.equal(q.totals.revenueIncVat, 2500);
    strict_1.default.equal(q.totals.costQuoted, 0);
    strict_1.default.equal(q.totals.profitQuoted, 2500);
    strict_1.default.equal(q.totals.linesWithoutCost, 0); // ctl no longer counted (see prior round's own change, unaffected by this one)
    // profitExcelBasis/discountScenarios unaffected -- no items/shipping here, all zero/degenerate.
    strict_1.default.equal(q.discountScenarios.length, 4);
    strict_1.default.ok(q.discountScenarios.every((s) => s.profitExcelBasis === 0 && s.totalPriceIncVat === 0 && s.profit === 0));
    strict_1.default.equal(q.profitExcelBasisQuoted, 0);
});
// claude_prompt.txt ("Cost & Profit page — change margin/cost calculation
// and adjust the quotation card layout"): the three dedicated tests the
// task's own "Tests" section asks for, using its own worked example
// (cost 1,000, markup 54%, "Unit price inc. VAT" 1,648) as the primary
// vector, so the expected numbers are the task's own stated sanity check,
// not independently invented.
(0, node_test_1.test)('Change 1: line Revenue inc. VAT reverts to the real line TOTAL (qty x unit price), not the markup price without VAT', () => {
    const quotation = baseQuotation({
        groups: [baseGroup({ id: 'gMarkup', currency: 'THB', actualExchangeRate: 1, shippingCost: 0, shippingCostFc: null, importTax: 0 })],
        totalDue: 1647.8,
        lines: [
            // cost 1,000, markup 54% -> markup price before VAT 1,540.00 exactly;
            // x 1.07 VAT = 1,647.80 exactly, the real stored "unit price inc.
            // VAT" -- chosen so Change 2's VAT-removal divides back out cleanly,
            // unlike the v196/v197 task text's rounded-for-prose "1,648".
            { lineType: 'external', description: 'Example part', quantity: 1, unitPrice: 1647.8, unit: 'pcs', unitCost: 1000, unitCostForeign: 1000, markupPercent: 54, priceIncludesVat: true, externalGroupId: 'gMarkup', sortOrder: 0, importTaxAmount: null },
        ],
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([quotation], { month: '2026-10', statuses: ['accepted'] });
    const q = report.projects[0].quotations[0];
    const line = q.groups[0].lines[0];
    // "Unit price inc. VAT" stays exactly what it was -- this column is not
    // touched (task: "Do not move, rename... any existing column").
    strict_1.default.equal(line.unitPriceIncVat, 1647.8);
    // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
    // the quotation TOTAL..."), Change 1: revenueIncVat = qty x unit price
    // inc. VAT -- the real line TOTAL, 1,647.80 -- NOT 1,540 (the v196/v197
    // markup-price-without-VAT basis, cost x (1+markup), which this round
    // stops using as revenue).
    strict_1.default.equal(line.revenueIncVat, 1647.8);
    // claude_prompt.txt, Change 2: revenue without VAT = that TOTAL with VAT
    // removed (1,647.80 / 1.07 = 1,540.00 exactly) -- the task's own sanity
    // check (revenue 1,540, profit 540, margin 35.065%), now derived the
    // correct way (from the real TOTAL, not re-derived from cost x markup).
    strict_1.default.equal(line.revenueExVat, 1540);
    const profit = line.revenueExVat - (line.costQuoted ?? 0);
    strict_1.default.equal(profit, 540);
    const marginRounded3dp = Math.round((profit / line.revenueExVat) * 100 * 1000) / 1000;
    strict_1.default.equal(marginRounded3dp, 35.065);
    // The same basis change reaches the quotation header (q.twoTotals) --
    // "apply this at the source... every place derived from it follows
    // automatically", exactly as the task instructs.
    strict_1.default.equal(q.twoTotals.revenue, 1540);
    strict_1.default.equal(q.twoTotals.profitQuoted, 540);
});
(0, node_test_1.test)('Part B: Cost and Revenue both include shipping (incl. transfer fee) and import tax -- the task\'s own sanity example', () => {
    const quotation = baseQuotation({
        groups: [baseGroup({
                id: 'gShip', currency: 'THB', actualExchangeRate: 1,
                shippingCost: 10000, shippingCostFc: null, transferFee: 0, importTax: 0,
            })],
        totalDue: 12347.8,
        shippingTotal: 10000,
        lines: [
            { lineType: 'external', description: 'Example part', quantity: 1, unitPrice: 1647.8, unit: 'pcs', unitCost: 1000, unitCostForeign: 1000, markupPercent: 54, priceIncludesVat: true, externalGroupId: 'gShip', sortOrder: 0, importTaxAmount: null },
            { lineType: 'shipping', description: 'Estimated Shipping Cost', quantity: 1, unitPrice: 0, unit: null, unitCost: 10000, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gShip', sortOrder: 1, importTaxAmount: null },
        ],
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([quotation], { month: '2026-10', statuses: ['accepted'] });
    const q = report.projects[0].quotations[0];
    // claude_prompt.txt ("Cost & Profit: both sides include shipping,
    // transfer fee and import tax"), Part B's own sanity example: "item cost
    // 1,000 at 54% markup, shipping cost 10,000 charged to the customer at
    // 10,000 before VAT (10,700 incl. VAT), no import tax, no transfer fee ->
    // Cost 11,000, Revenue 11,540, Profit 540, Margin 4.679%." Verified here
    // against the calculator's own output, not hardcoded -- now via Change
    // 2's corrected formula (goods TOTAL with VAT removed), which reproduces
    // these exact numbers because this fixture's unit price (1,647.80) is
    // the precise, unrounded VAT-inclusive total.
    strict_1.default.equal(q.twoTotals.quotationTotal, 12347.8); // the task's own "Quotation total unchanged" (12,348 rounded for prose)
    strict_1.default.equal(q.twoTotals.costQuoted, 11000);
    strict_1.default.equal(q.twoTotals.costBank, 11000);
    strict_1.default.equal(q.twoTotals.revenue, 11540);
    strict_1.default.equal(q.twoTotals.profitQuoted, 540);
    strict_1.default.equal(q.twoTotals.profitBank, 540);
    const marginRounded3dp = Math.round((q.twoTotals.profitQuoted / q.twoTotals.revenue) * 100 * 1000) / 1000;
    strict_1.default.equal(marginRounded3dp, 4.679);
    // The "Price with discount" table's Cost column (same costQuoted/
    // costBank, read by CostAndProfitPage.tsx) carries the same full figure
    // on every row (no discount on this quotation, so Revenue at d=0 equals
    // twoTotals.revenue too).
    strict_1.default.ok(q.discountScenarios.every((s) => s.costQuoted === 11000 && s.costBank === 11000));
    strict_1.default.equal(q.discountScenarios.find((s) => s.discountPercent === 0).revenue, 11540);
});
(0, node_test_1.test)('Part B: the quotation\'s own discount applies to goods revenue only, never to shipping or import tax', () => {
    const buildWithDiscount = (discountAmount) => baseQuotation({
        discountAmount,
        partsSubtotal: 1647.8,
        groups: [baseGroup({
                id: 'gDiscount', currency: 'THB', actualExchangeRate: 1,
                shippingCost: 10000, shippingCostFc: null, transferFee: 0, importTax: 500,
            })],
        totalDue: 12847.8 - discountAmount,
        shippingTotal: 10000,
        lines: [
            { lineType: 'external', description: 'Example part', quantity: 1, unitPrice: 1647.8, unit: 'pcs', unitCost: 1000, unitCostForeign: 1000, markupPercent: 54, priceIncludesVat: true, externalGroupId: 'gDiscount', sortOrder: 0, importTaxAmount: null },
            { lineType: 'import_tax', description: 'Import Tax', quantity: 1, unitPrice: 500, unit: null, unitCost: 500, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gDiscount', sortOrder: 1, importTaxAmount: null },
            { lineType: 'shipping', description: 'Estimated Shipping Cost', quantity: 1, unitPrice: 0, unit: null, unitCost: 10000, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gDiscount', sortOrder: 2, importTaxAmount: null },
        ],
    });
    // No discount: Revenue = 1,540 (goods, ex-VAT) + 10,000 (shipping ex-VAT)
    // + 500 (import tax) = 12,040.
    const noDiscount = (0, cost_profit_calculator_1.buildCostProfitReport)([buildWithDiscount(0)], { month: '2026-10', statuses: ['accepted'] }).projects[0].quotations[0];
    strict_1.default.equal(noDiscount.twoTotals.revenue, 12040);
    // claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match
    // the quotation TOTAL; profit and margin use revenue without VAT derived
    // from that TOTAL"), Change 2: "Do NOT subtract the VAT-inclusive
    // discount amount from an ex-VAT revenue" -- a stored discount of
    // 164.78 (VAT-inclusive, exactly 10% of the 1,647.80 goods TOTAL) is
    // subtracted from the VAT-INCLUSIVE goods total FIRST, then VAT is
    // removed: (1,647.80 - 164.78) / 1.07 = 1,386.00 exactly -- an ex-VAT
    // reduction of exactly 154.00 (goods revenue 1,540 -> 1,386), NOT
    // 164.78 (what subtracting the VAT-inclusive amount straight from an
    // ex-VAT revenue would wrongly give -- the exact bug this round fixes).
    // Shipping (10,000) and import tax (500) are completely untouched:
    // 1,386 + 10,000 + 500 = 11,886.
    const discounted = (0, cost_profit_calculator_1.buildCostProfitReport)([buildWithDiscount(164.78)], { month: '2026-10', statuses: ['accepted'] }).projects[0].quotations[0];
    strict_1.default.equal(discounted.twoTotals.revenue, 11886);
    strict_1.default.equal((0, cost_profit_calculator_1.round2)(noDiscount.twoTotals.revenue - discounted.twoTotals.revenue), 154);
    // Cost is entirely unaffected by the discount (discount is a revenue-side
    // adjustment only).
    strict_1.default.equal(discounted.twoTotals.costQuoted, noDiscount.twoTotals.costQuoted);
});
(0, node_test_1.test)('Change 1 & 2: Quotation total (what the customer pays) is unchanged by Part A/B', () => {
    const quotation = baseQuotation({
        groups: [baseGroup({
                id: 'gTotal', currency: 'THB', actualExchangeRate: 1,
                shippingCost: 10000, shippingCostFc: null, transferFee: 0, importTax: 500,
            })],
        totalDue: 13148, // the real stored total -- a fixed DB value, not recomputed from lines; untouched by Part A/B regardless of composition
        shippingTotal: 10000,
        lines: [
            { lineType: 'external', description: 'Example part', quantity: 1, unitPrice: 1647.8, unit: 'pcs', unitCost: 1000, unitCostForeign: 1000, markupPercent: 54, priceIncludesVat: true, externalGroupId: 'gTotal', sortOrder: 0, importTaxAmount: null },
            { lineType: 'import_tax', description: 'Import Tax', quantity: 1, unitPrice: 500, unit: null, unitCost: 500, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gTotal', sortOrder: 1, importTaxAmount: null },
            { lineType: 'shipping', description: 'Estimated Shipping Cost', quantity: 1, unitPrice: 0, unit: null, unitCost: 10000, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gTotal', sortOrder: 2, importTaxAmount: null },
        ],
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([quotation], { month: '2026-10', statuses: ['accepted'] });
    const q = report.projects[0].quotations[0];
    // "Quotation total" is the stored total, verbatim, in both places it's
    // shown -- untouched by Part A or Part B, which only touch Revenue/Cost/
    // Profit/Margin.
    strict_1.default.equal(q.twoTotals.quotationTotal, 13148);
    strict_1.default.equal(q.reconcile.headerTotal, 13148);
    // Revenue/Cost, by contrast, DO reflect the shipping+import-tax-inclusive
    // basis (12,040 / 11,500: item 1,540 ex-VAT/1,000 + shipping ex-VAT
    // 10,000/10,000 + import tax 500/500) -- confirming the two are
    // independent, as the task requires ("Quotation total ... is NOT
    // changed").
    strict_1.default.equal(q.twoTotals.revenue, 12040);
    strict_1.default.equal(q.twoTotals.costQuoted, 11500);
    strict_1.default.equal(q.twoTotals.costBank, 11500);
});
// claude_prompt.txt ("Cost & Profit — make line Revenue inc. VAT match the
// quotation TOTAL; profit and margin use revenue without VAT derived from
// that TOTAL"), "Sanity example": QTM261125001 -- lines cost 64,360 (Qty
// 2, unit 53,030, the v197 Part A ceil-to-10 vector: cost 32,180 x 54%
// markup -> 53,030/unit) and cost 10,105 (Qty 1, unit 16,660, v197's other
// vector), no shipping, no import tax, discount 10%. This single fixture
// exercises the task's own worked numbers end-to-end AND the "Required
// consistency" rules in one place.
(0, node_test_1.test)('Sanity example QTM261125001: line TOTAL, revenue without VAT, and the three Required-consistency rules', () => {
    const group = baseGroup({
        id: 'gSanity', currency: 'THB', actualExchangeRate: 1,
        shippingCost: 0, shippingCostFc: null, transferFee: 0, importTax: 0, importTaxPercent: null,
    });
    const quotation = baseQuotation({
        id: 'qSanity',
        number: 'QTM261125001',
        groups: [group],
        discountAmount: 12272, // 10% of the 122,720 goods TOTAL, stored VAT-inclusive
        discountPercent: 10,
        partsSubtotal: 122720,
        totalDue: 110448, // 122,720 - 12,272 -- the real stored total, no shipping/import tax to add
        shippingTotal: 0,
        lines: [
            { lineType: 'external', description: 'Part A', quantity: 2, unitPrice: 53030, unit: 'pcs', unitCost: 32180, unitCostForeign: 32180, markupPercent: 54, priceIncludesVat: true, externalGroupId: 'gSanity', sortOrder: 0, importTaxAmount: null },
            { lineType: 'external', description: 'Part B', quantity: 1, unitPrice: 16660, unit: 'pcs', unitCost: 10105, unitCostForeign: 10105, markupPercent: 54, priceIncludesVat: true, externalGroupId: 'gSanity', sortOrder: 1, importTaxAmount: null },
        ],
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([quotation], { month: '2026-10', statuses: ['accepted'] });
    const q = report.projects[0].quotations[0];
    const partA = q.groups[0].lines[0];
    const partB = q.groups[0].lines[1];
    // Change 1: line Revenue inc. VAT = qty x unit price inc. VAT, exactly --
    // the task's own "106,060.00 and 16,660.00 (Total row 122,720.00)".
    strict_1.default.equal(partA.revenueIncVat, 106060);
    strict_1.default.equal(partB.revenueIncVat, 16660);
    // Change 2: revenue without VAT = that TOTAL with VAT removed -- the
    // task's own "≈99,121.50 and ≈15,570.09"; line profit "≈34,761.50 and
    // ≈5,465.09"; margins "≈35.07% and ≈35.10%".
    strict_1.default.equal(partA.revenueExVat, 99121.5);
    strict_1.default.equal(partB.revenueExVat, 15570.09);
    const profitA = partA.revenueExVat - (partA.costQuoted ?? 0);
    const profitB = partB.revenueExVat - (partB.costQuoted ?? 0);
    strict_1.default.equal(profitA, 34761.5);
    strict_1.default.equal(profitB, 5465.09);
    strict_1.default.equal(Math.round((profitA / partA.revenueExVat) * 100 * 100) / 100, 35.07);
    strict_1.default.equal(Math.round((profitB / partB.revenueExVat) * 100 * 100) / 100, 35.1);
    // Required consistency #3: "The Items-table Total row sums the line
    // values shown above it" -- Revenue inc. VAT 122,720.00 (the v196
    // Change-3 Total row, unaffected by this round's own scope), Profit
    // (ex-VAT basis) ≈40,226.59.
    strict_1.default.equal((0, cost_profit_calculator_1.round2)(partA.revenueIncVat + partB.revenueIncVat), 122720);
    strict_1.default.equal((0, cost_profit_calculator_1.round2)(profitA + profitB), 40226.59);
    // Required consistency #1: "The Price with discount table's Quotation
    // total column equals the real quotation total again" -- No-discount row
    // 122,720.00 (the goods TOTAL, no shipping/import tax here); 10% row
    // 110,448.00, which must equal the header Quotation total (q.twoTotals.
    // quotationTotal, the stored total) exactly, since this quotation's own
    // discount IS 10%.
    const d0 = q.discountScenarios.find((s) => s.discountPercent === 0);
    const d10 = q.discountScenarios.find((s) => s.discountPercent === 10);
    strict_1.default.equal(d0.quotationTotal, 122720);
    strict_1.default.equal(d10.quotationTotal, 110448);
    strict_1.default.equal(d10.quotationTotal, q.twoTotals.quotationTotal);
    // The task's own "Price with discount" figures, both rows. Margins are
    // the task's own "≈" (hand-derived-from-a-screenshot) approximations --
    // verified here to 3dp precision; the no-discount row's exact value
    // (35.074%) differs from the task's rounder "≈35.073%" by one in the
    // last digit, reported rather than adjusted, per the task's own
    // instruction ("if your result differs, report it instead of adjusting
    // the code").
    strict_1.default.equal(d0.revenue, 114691.59);
    strict_1.default.equal(d0.costQuoted, 74465);
    strict_1.default.equal((0, cost_profit_calculator_1.round2)(d0.revenue - d0.costQuoted), 40226.59);
    strict_1.default.equal(Math.round(((d0.revenue - d0.costQuoted) / d0.revenue) * 100 * 1000) / 1000, 35.074);
    strict_1.default.equal(d10.revenue, 103222.43);
    strict_1.default.equal(d10.costQuoted, 74465);
    strict_1.default.equal((0, cost_profit_calculator_1.round2)(d10.revenue - d10.costQuoted), 28757.43);
    strict_1.default.equal(Math.round(((d10.revenue - d10.costQuoted) / d10.revenue) * 100 * 1000) / 1000, 27.86);
    // Required consistency #2: "The quotation header Revenue/Cost/Profit/
    // Margin equal the row of the discount table that matches the
    // quotation's own discount percent" -- this quotation's discount IS 10%,
    // so q.twoTotals must equal the d10 row exactly.
    strict_1.default.deepEqual(q.twoTotals, {
        quotationTotal: 110448,
        revenue: 103222.43,
        costQuoted: 74465,
        costBank: 74465,
        profitQuoted: 28757.43,
        profitBank: 28757.43,
    });
    // "the discount amount and percentage are unchanged" -- the discount
    // calculation itself (q.discount) is untouched by this round.
    strict_1.default.deepEqual(q.discount, { amountIncVat: 12272, percentOfPartsSubtotal: 10 });
    strict_1.default.equal(q.discountPercent, 10);
});
(0, node_test_1.test)('discount: null when there is no discount amount stored (0 or NULL)', () => {
    const zero = baseQuotation({ discountAmount: 0, partsSubtotal: 5000 });
    strict_1.default.equal((0, cost_profit_calculator_1.buildCostProfitReport)([zero], { month: '2026-10', statuses: ['accepted'] }).projects[0].quotations[0].discount, null);
    const nullDiscount = baseQuotation({ id: 'qNullDiscount', discountAmount: null, partsSubtotal: 5000 });
    strict_1.default.equal((0, cost_profit_calculator_1.buildCostProfitReport)([nullDiscount], { month: '2026-10', statuses: ['accepted'] }).projects[0].quotations[0].discount, null);
});
(0, node_test_1.test)('discountPercent: pass-through of discount_value, independent of discountAmount/discount', () => {
    // claude_prompt.txt ("show the discount percentage..."): null when the
    // column itself is null/absent -- unaffected by whether `discount`
    // (derived from discountAmount) is null or not.
    const noDiscountAtAll = baseQuotation({ discountAmount: 0, discountPercent: null, partsSubtotal: 5000 });
    strict_1.default.equal((0, cost_profit_calculator_1.buildCostProfitReport)([noDiscountAtAll], { month: '2026-10', statuses: ['accepted'] }).projects[0].quotations[0].discountPercent, null);
    // A real column value of 0 (not null) is read as-is -- still 0, not coerced to null.
    const zeroPercent = baseQuotation({ id: 'qZeroPercent', discountAmount: 0, discountPercent: 0, partsSubtotal: 5000 });
    strict_1.default.equal((0, cost_profit_calculator_1.buildCostProfitReport)([zeroPercent], { month: '2026-10', statuses: ['accepted'] }).projects[0].quotations[0].discountPercent, 0);
    // 12.5% -- read as-is, no rounding, no derivation from discountAmount.
    const halfPercent = baseQuotation({ id: 'qHalfPercent', discountAmount: 625, discountPercent: 12.5, partsSubtotal: 5000 });
    strict_1.default.equal((0, cost_profit_calculator_1.buildCostProfitReport)([halfPercent], { month: '2026-10', statuses: ['accepted'] }).projects[0].quotations[0].discountPercent, 12.5);
});
(0, node_test_1.test)('vector 5: legacy group (shippingCostFc null) with a stock-portion weight split', () => {
    const group = baseGroup({
        id: 'gLegacy',
        currency: 'USD',
        shippingCostFc: null,
        shippingCost: 1000,
        transferFee: null,
        containsStockItems: true,
        importTax: 0,
        parts: [
            { groupId: 'gLegacy', qty: 10, unitWeight: 2, hasStockPortion: true, stockQty: 4 }, // 8kg of 20kg total is "stock"
            { groupId: 'gLegacy', qty: 5, unitWeight: 2, hasStockPortion: false, stockQty: 0 },
        ],
    });
    const quotation = baseQuotation({
        groups: [group],
        totalDue: 1000,
        shippingTotal: (0, cost_profit_calculator_1.round2)((0, cost_profit_calculator_1.round2)(1000 - (0, cost_profit_calculator_1.round2)(1000 * (8 / 30))) * 1.07),
        lines: [
            { lineType: 'shipping', description: 'Estimated Shipping Cost', quantity: 1, unitPrice: 0, unit: null, unitCost: 1000, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gLegacy', sortOrder: 0, importTaxAmount: null },
        ],
    });
    const resultA = (0, cost_profit_calculator_1.shippingRevenueExVat)(group, 'A');
    const resultB = (0, cost_profit_calculator_1.shippingRevenueExVat)(group, 'B');
    const expectedStockPortion = (0, cost_profit_calculator_1.round2)(1000 * (8 / 30));
    const expectedCustomerPortion = (0, cost_profit_calculator_1.round2)(1000 - expectedStockPortion);
    const expectedCustomerAmount = (0, cost_profit_calculator_1.round2)(expectedCustomerPortion * 1.07);
    strict_1.default.equal(resultA.customerAmount, expectedCustomerAmount);
    strict_1.default.equal(resultB.customerAmount, expectedCustomerAmount);
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([quotation], { month: '2026-10', statuses: ['accepted'] });
    const shippingLine = report.projects[0].quotations[0].groups[0].lines.find((l) => l.kind === 'shipping');
    strict_1.default.equal(shippingLine.unitPriceIncVat, expectedCustomerAmount);
    strict_1.default.equal(report.projects[0].quotations[0].groups[0].lines.length, 1);
});
(0, node_test_1.test)('vector 6: month boundary (Bangkok local time) and status-date fallback', () => {
    strict_1.default.equal((0, cost_profit_calculator_1.bangkokMonthOf)(new Date('2026-10-31T16:30:00Z')), '2026-10');
    strict_1.default.equal((0, cost_profit_calculator_1.bangkokMonthOf)(new Date('2026-10-31T17:30:00Z')), '2026-11');
    strict_1.default.equal((0, cost_profit_calculator_1.bangkokDateOf)(new Date('2026-10-31T17:30:00Z')), '2026-11-01');
    const q1 = baseQuotation({ acceptedAt: null, issueDate: '2026-10-05' });
    const r1 = (0, cost_profit_calculator_1.buildCostProfitReport)([q1], { month: '2026-10', statuses: ['accepted'] });
    strict_1.default.equal(r1.projects[0].quotations[0].statusDateEstimated, true);
    strict_1.default.equal(r1.projects[0].quotations[0].statusDate, '2026-10-05');
    const q2 = baseQuotation({ status: 'sent', acceptedAt: null, sentAt: new Date('2026-10-09T03:00:00Z') });
    const onlyAccepted = (0, cost_profit_calculator_1.buildCostProfitReport)([q2], { month: '2026-10', statuses: ['accepted'] });
    strict_1.default.equal(onlyAccepted.projects.length, 0);
    const withSent = (0, cost_profit_calculator_1.buildCostProfitReport)([q2], { month: '2026-10', statuses: ['accepted', 'sent'] });
    strict_1.default.equal(withSent.projects.length, 1);
    strict_1.default.equal(withSent.projects[0].quotations[0].statusDateEstimated, false);
});
(0, node_test_1.test)('roundUpToStep: THB step 1 vs non-THB step 10', () => {
    strict_1.default.equal((0, cost_profit_calculator_1.roundUpToStep)(123.41, 10), 130);
    strict_1.default.equal((0, cost_profit_calculator_1.roundUpToStep)(123.41, 1), 124);
    strict_1.default.equal((0, cost_profit_calculator_1.roundUpToStep)(120, 10), 120);
});
(0, node_test_1.test)('shipping rule B: new-style group WITH a stock portion still applies the weight-ratio split', () => {
    const group = baseGroup({
        id: 'gStockPortion',
        currency: 'USD',
        exchangeRate: 33.5,
        shippingCostFc: 20,
        shippingCost: 670,
        transferFee: 1350,
        containsStockItems: true,
        parts: [
            { groupId: 'gStockPortion', qty: 10, unitWeight: 2, hasStockPortion: true, stockQty: 4 },
            { groupId: 'gStockPortion', qty: 5, unitWeight: 2, hasStockPortion: false, stockQty: 0 },
        ],
    });
    strict_1.default.equal((0, cost_profit_calculator_1.shippingRevenueExVat)(group, 'A').customerAmount, 1518);
    strict_1.default.equal((0, cost_profit_calculator_1.shippingRevenueExVat)(group, 'B').customerAmount, 1591.33);
});
// claude_prompt.txt ("Cost & Profit report: list quotations of every
// status, count only accepted ones in all totals"). Check section's
// three required cases.
(0, node_test_1.test)('accepted-only aggregation: one accepted + one sent + one draft, same project -- all three listed, project/grand totals = the accepted one only', () => {
    const ALL_STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'expired'];
    const accepted = baseQuotation({
        id: 'qAccepted',
        status: 'accepted',
        projectId: 'p1',
        projectName: 'Project One',
        totalDue: 1000,
        acceptedAt: new Date('2026-10-10T03:00:00Z'),
    });
    const sent = baseQuotation({
        id: 'qSent',
        status: 'sent',
        projectId: 'p1',
        projectName: 'Project One',
        totalDue: 500,
        acceptedAt: null,
        sentAt: new Date('2026-10-11T03:00:00Z'),
    });
    const draft = baseQuotation({
        id: 'qDraft',
        status: 'draft',
        projectId: 'p1',
        projectName: 'Project One',
        totalDue: 300,
        issueDate: '2026-10-12',
        acceptedAt: null,
        sentAt: null,
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([accepted, sent, draft], { month: '2026-10', statuses: [...ALL_STATUSES] });
    // decision 1: every status listed.
    strict_1.default.equal(report.projects.length, 1);
    strict_1.default.equal(report.projects[0].quotations.length, 3);
    // decision 3: each quotation keeps its own figures.
    const byId = new Map(report.projects[0].quotations.map((q) => [q.id, q]));
    strict_1.default.equal(byId.get('qAccepted').totals.revenueIncVat, 1000);
    strict_1.default.equal(byId.get('qSent').totals.revenueIncVat, 500);
    strict_1.default.equal(byId.get('qDraft').totals.revenueIncVat, 300);
    // Find 2: draft's statusDate is its own issueDate, not an estimate.
    strict_1.default.equal(byId.get('qDraft').statusDate, '2026-10-12');
    strict_1.default.equal(byId.get('qDraft').statusDateEstimated, false);
    // decision 2: project AND grand totals/twoTotals = the accepted
    // quotation's figures only (1000), not 1000+500+300.
    strict_1.default.equal(report.projects[0].totals.revenueIncVat, 1000);
    strict_1.default.equal(report.projects[0].twoTotals.quotationTotal, 1000);
    strict_1.default.equal(report.totals.revenueIncVat, 1000);
    strict_1.default.equal(report.twoTotals.quotationTotal, 1000);
});
(0, node_test_1.test)('a project with only a sent quotation: listed, but its totals (and the grand totals) are null -- "--"', () => {
    const ALL_STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'expired'];
    const sentOnly = baseQuotation({
        id: 'qSentOnly',
        status: 'sent',
        projectId: 'p2',
        projectName: 'Project Two',
        totalDue: 777,
        acceptedAt: null,
        sentAt: new Date('2026-10-05T03:00:00Z'),
    });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([sentOnly], { month: '2026-10', statuses: [...ALL_STATUSES] });
    strict_1.default.equal(report.projects.length, 1);
    strict_1.default.equal(report.projects[0].quotations.length, 1);
    // the quotation itself still shows its own figure (decision 3).
    strict_1.default.equal(report.projects[0].quotations[0].totals.revenueIncVat, 777);
    // decision 5: the project header's total cells are null ("--"), not 0.
    strict_1.default.equal(report.projects[0].totals.revenueIncVat, null);
    strict_1.default.equal(report.projects[0].totals.profitQuoted, null);
    strict_1.default.equal(report.projects[0].totals.bufferGain, null);
    strict_1.default.equal(report.projects[0].twoTotals.quotationTotal, null);
    strict_1.default.equal(report.projects[0].twoTotals.revenue, null);
    strict_1.default.equal(report.projects[0].twoTotals.profitQuoted, null);
    // nothing accepted anywhere this month -> grand totals null too.
    strict_1.default.equal(report.totals.revenueIncVat, null);
    strict_1.default.equal(report.twoTotals.quotationTotal, null);
});
(0, node_test_1.test)('a month with no quotations at all: projects is empty (the only case the empty-state applies to)', () => {
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([], { month: '2026-10', statuses: ['draft', 'sent', 'accepted', 'rejected', 'expired'] });
    strict_1.default.equal(report.projects.length, 0);
});
(0, node_test_1.test)('grouping: No project bucket and Various client', () => {
    const qA = baseQuotation({ id: 'a', projectId: null, clientName: 'Client A', totalDue: 100 });
    const qB = baseQuotation({ id: 'b', projectId: null, clientName: 'Client B', totalDue: 200 });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([qA, qB], { month: '2026-10', statuses: ['accepted'] });
    strict_1.default.equal(report.projects.length, 1);
    strict_1.default.equal(report.projects[0].name, 'No project');
    strict_1.default.equal(report.projects[0].clientName, 'Various');
    strict_1.default.equal(report.projects[0].totals.revenueIncVat, 300);
});
(0, node_test_1.test)('shipping rule B: new vectors table', () => {
    const cases = [
        { group: { currency: 'USD', exchangeRate: 33.5, shippingCostFc: 20, shippingCost: 670, transferFee: 1350 }, a: 2070, b: 2170 },
        { group: { currency: 'EUR', exchangeRate: 39.4, shippingCostFc: 10, shippingCost: 394, transferFee: 1750 }, a: 2180, b: 2300 },
        { group: { currency: 'THB', exchangeRate: 1, shippingCostFc: 500, shippingCost: 500, transferFee: 0 }, a: 535, b: 535 },
        { group: { currency: 'EUR', exchangeRate: 38.2103, shippingCostFc: 125, shippingCost: (0, cost_profit_calculator_1.round2)(125 * 38.2103), transferFee: 1750 }, a: 6870, b: 6990 },
        { group: { currency: 'SGD', exchangeRate: 28.1514, shippingCostFc: 150, shippingCost: (0, cost_profit_calculator_1.round2)(150 * 28.1514), transferFee: 1350 }, a: 5870, b: 5970 },
        { group: { currency: 'SGD', exchangeRate: 28, shippingCostFc: 550, shippingCost: 15400, transferFee: 1350 }, a: 17830, b: 17930 },
        { group: { currency: 'USD', exchangeRate: 33.5, shippingCostFc: 0, shippingCost: 0, transferFee: null }, a: 0, b: 0 },
        { group: { currency: 'USD', exchangeRate: 1, shippingCostFc: 650, shippingCost: 650, transferFee: 1350 }, a: 2050, b: 2140 },
    ];
    for (const { group: overrides, a, b } of cases) {
        const group = baseGroup(overrides);
        strict_1.default.equal((0, cost_profit_calculator_1.shippingRevenueExVat)(group, 'A').customerAmount, a, `rule A for ${JSON.stringify(overrides)}`);
        strict_1.default.equal((0, cost_profit_calculator_1.shippingRevenueExVat)(group, 'B').customerAmount, b, `rule B for ${JSON.stringify(overrides)}`);
    }
});
(0, node_test_1.test)('shipping rule detection: A-selected, B-selected, both-match, and neither-matches', () => {
    const group = baseGroup({ currency: 'USD', exchangeRate: 33.5, shippingCostFc: 20, shippingCost: 670, transferFee: 1350 });
    strict_1.default.equal((0, cost_profit_calculator_1.detectShippingRule)([group], 2070), 'A');
    strict_1.default.equal((0, cost_profit_calculator_1.detectShippingRule)([group], 2170), 'B');
    const noShipping = baseGroup({ currency: 'USD', exchangeRate: 33.5, shippingCostFc: 0, shippingCost: 0, transferFee: null });
    strict_1.default.equal((0, cost_profit_calculator_1.detectShippingRule)([noShipping], 0), 'B');
    strict_1.default.equal((0, cost_profit_calculator_1.detectShippingRule)([group], 99999), 'A');
});
(0, node_test_1.test)('shipping rule: a quotation saved under A reconciles cleanly; a mismatched one is flagged', () => {
    const group = baseGroup({ id: 'gMatch', currency: 'USD', exchangeRate: 33.5, shippingCostFc: 20, shippingCost: 670, transferFee: 1350, importTax: 0 });
    const matching = baseQuotation({
        id: 'qMatch',
        groups: [group],
        shippingTotal: 2070,
        totalDue: 2070,
        lines: [
            { lineType: 'shipping', description: 'Estimated Shipping Cost', quantity: 1, unitPrice: 0, unit: null, unitCost: 670, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gMatch', sortOrder: 0, importTaxAmount: null },
        ],
    });
    const matchReport = (0, cost_profit_calculator_1.buildCostProfitReport)([matching], { month: '2026-10', statuses: ['accepted'] });
    strict_1.default.equal(matchReport.projects[0].quotations[0].reconcile.diff, 0);
    const mismatched = baseQuotation({
        id: 'qMismatch',
        groups: [group],
        shippingTotal: 5000,
        totalDue: 5000,
        lines: [
            { lineType: 'shipping', description: 'Estimated Shipping Cost', quantity: 1, unitPrice: 0, unit: null, unitCost: 670, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: 'gMatch', sortOrder: 0, importTaxAmount: null },
        ],
    });
    const mismatchReport = (0, cost_profit_calculator_1.buildCostProfitReport)([mismatched], { month: '2026-10', statuses: ['accepted'] });
    strict_1.default.ok(Math.abs(mismatchReport.projects[0].quotations[0].reconcile.diff) > 0.05);
});
(0, node_test_1.test)('grouping: project client wins over per-quotation client when set', () => {
    const qA = baseQuotation({ id: 'a', projectId: 'p1', projectName: 'Project One', clientName: 'Client A', projectClientName: 'Project Client', totalDue: 100 });
    const report = (0, cost_profit_calculator_1.buildCostProfitReport)([qA], { month: '2026-10', statuses: ['accepted'] });
    strict_1.default.equal(report.projects[0].clientName, 'Project Client');
});
(0, node_test_1.test)('monthly dashboard aggregation: ACCEPTED ONLY -- a Sent quotation is excluded, revenue = stored total, one empty month, one null total', () => {
    const aug = baseQuotation({
        id: 'mAug', status: 'accepted', issueDate: '2026-08-15', acceptedAt: new Date('2026-08-15T03:00:00Z'),
        projectName: null, totalDue: 1000,
        lines: [{ lineType: 'stock', description: 'Item A', quantity: 1, unitPrice: 1000, unit: 'pcs', unitCost: 600, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: null, sortOrder: 0, importTaxAmount: null }],
    });
    const sep = baseQuotation({
        id: 'mSep', status: 'accepted', issueDate: '2026-09-10', acceptedAt: new Date('2026-09-10T03:00:00Z'),
        projectName: 'Sep Project', totalDue: 2000,
        lines: [{ lineType: 'stock', description: 'Item B', quantity: 1, unitPrice: 2000, unit: 'pcs', unitCost: 1000, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: null, sortOrder: 0, importTaxAmount: null }],
    });
    // claude_prompt.txt ("Dashboard counts Accepted quotations only"): a
    // SENT quotation in the same issue month as an accepted one -- must now
    // be fully excluded (quotationCount, revenue, cost, profit, margin, and
    // the project list all exclude it). Prior round's test proved the
    // opposite (Sent WAS counted) -- this is the behavior this round flips.
    const octSent = baseQuotation({
        id: 'mOctSent', status: 'sent', issueDate: '2026-10-05', sentAt: new Date('2026-10-05T03:00:00Z'), acceptedAt: null,
        projectName: 'Sent Project', totalDue: 1500,
        lines: [{ lineType: 'stock', description: 'Item C', quantity: 1, unitPrice: 1500, unit: 'pcs', unitCost: 1500, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: null, sortOrder: 0, importTaxAmount: null }],
    });
    const octAccepted = baseQuotation({
        id: 'mOctAccepted', status: 'accepted', issueDate: '2026-10-12', acceptedAt: new Date('2026-10-12T03:00:00Z'),
        projectName: null, totalDue: 1800,
        lines: [{ lineType: 'stock', description: 'Item E', quantity: 1, unitPrice: 1800, unit: 'pcs', unitCost: 900, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: null, sortOrder: 0, importTaxAmount: null }],
    });
    // A second October (accepted) quotation with a NULL total -- counted
    // (quotationCount), but contributes 0 to the month's revenue/profit sums
    // (its own cost of 1 still counts -- unchanged, disclosed rule from the
    // prior round).
    const octNull = baseQuotation({
        id: 'mOctNull', status: 'accepted', issueDate: '2026-10-20', acceptedAt: new Date('2026-10-20T03:00:00Z'),
        projectName: null, totalDue: null,
        lines: [{ lineType: 'stock', description: 'Item D', quantity: 1, unitPrice: 999, unit: 'pcs', unitCost: 1, unitCostForeign: null, markupPercent: null, priceIncludesVat: true, externalGroupId: null, sortOrder: 0, importTaxAmount: null }],
    });
    const report = (0, cost_profit_calculator_1.buildMonthlyCostProfitReport)([aug, sep, octSent, octAccepted, octNull], { month: '2026-10', months: 3 });
    strict_1.default.deepEqual(report.months.map((m) => m.month), ['2026-08', '2026-09', '2026-10']);
    strict_1.default.deepEqual(report.months[0], { month: '2026-08', quotationCount: 1, revenue: 1000, cost: 600, profit: 400, margin: 40 });
    strict_1.default.deepEqual(report.months[1], { month: '2026-09', quotationCount: 1, revenue: 2000, cost: 1000, profit: 1000, margin: 50 });
    // October: 2 quotations (octAccepted + octNull) -- octSent is excluded
    // entirely (old behavior, prior round: quotationCount would have been 3,
    // revenue 3,300, here it must be exactly as if octSent did not exist).
    strict_1.default.equal(report.months[2].quotationCount, 2);
    strict_1.default.equal(report.months[2].revenue, 1800); // octAccepted only -- octNull contributes 0
    strict_1.default.equal(report.months[2].cost, 901); // octAccepted's 900 + octNull's own 1 (cost still counts, disclosed)
    strict_1.default.equal(report.months[2].profit, 900); // octAccepted's profit only (octNull's is null, coalesced to 0)
    strict_1.default.equal(report.months[2].margin, 50);
    // averageMargin: mean of 40/50/50 (old -> new: was mean of 40/50/0 = 30,
    // since Sent's own numbers used to count toward October; now 46.7).
    strict_1.default.equal(report.averageMargin, 46.7);
    strict_1.default.equal(report.previousMonthMargin, 50); // Sep, unaffected by the status change
    // Project list for October: only octAccepted ("No project") and octNull
    // ("No project", 0 contribution) -- "Sent Project" must NOT appear at all.
    strict_1.default.deepEqual(report.projects, [{ projectName: 'No project', revenue: 1800, cost: 901, profit: 900, margin: 50 }]);
    strict_1.default.ok(!report.projects.some((p) => p.projectName === 'Sent Project'));
    const withEmptyMonth = (0, cost_profit_calculator_1.buildMonthlyCostProfitReport)([aug, sep, octSent, octAccepted, octNull], { month: '2026-10', months: 4 });
    strict_1.default.deepEqual(withEmptyMonth.months[0], { month: '2026-07', quotationCount: 0, revenue: 0, cost: 0, profit: 0, margin: null });
    const narrowWindow = (0, cost_profit_calculator_1.buildMonthlyCostProfitReport)([aug, sep, octSent], { month: '2026-09', months: 1 });
    strict_1.default.equal(narrowWindow.previousMonthMargin, 40);
    const noHistory = (0, cost_profit_calculator_1.buildMonthlyCostProfitReport)([sep, octSent], { month: '2026-09', months: 1 });
    strict_1.default.equal(noHistory.previousMonthMargin, null);
});
(0, node_test_1.test)('shiftMonthKey: year wraparound both directions', () => {
    strict_1.default.equal((0, cost_profit_calculator_1.shiftMonthKey)('2026-01', -1), '2025-12');
    strict_1.default.equal((0, cost_profit_calculator_1.shiftMonthKey)('2026-12', 1), '2027-01');
    strict_1.default.equal((0, cost_profit_calculator_1.shiftMonthKey)('2026-06', 0), '2026-06');
});
