// Pure Cost Control calculator: no NestJS, no I/O. All money is handled as integer
// satang (1/100 baht) and rounded to 2 decimals at every step, so no float drift.

export const VAT_RATE_PERCENT = 7;

const toCents = (n: number): number => Math.round(n * 100);
const fromCents = (c: number): number => c / 100;

// Rounded line total in satang: qty (3 decimals) x price (2 decimals).
export function lineTotalCents(quantity: number, unitPrice: number): number {
  return Math.round((Math.round(quantity * 1000) * toCents(unitPrice)) / 1000);
}

// amount x 1.07, rounded to 2 decimals.
export function withVatCents(cents: number): number {
  return Math.round((cents * (100 + VAT_RATE_PERCENT)) / 100);
}

export type CcLaborEntry = { workDate: string; technicianId: string; hours: number; description?: string | null };
export type CcVehicle = { technicianIds: string[]; isFar: boolean; fuelCost: number };
export type CcDay = { workDate: string; vehicleUsed: boolean; vehicles: CcVehicle[] };
export type CcPartItem = {
  source: 'quotation' | 'requisition' | 'external';
  workDate: string | null;
  quantity: number;
  unitCost: number;
  unitSellPrice: number;
};

export type CcInput = {
  rates: Record<string, number>; // technicianId -> global hourly rate
  labor: CcLaborEntry[];
  days: CcDay[];
  parts: CcPartItem[]; // already filtered: is_excluded = false
};

export type CcDayResult = {
  workDate: string;
  laborCost: number;
  travelCost: number;
  vehicleCosts: { travelLaborCost: number; fuelCost: number; travelCost: number }[];
  partsCost: number;
  dayTotal: number;
};

export type CcResult = {
  days: CcDayResult[];
  laborTotal: number;
  travelTotal: number;
  quotationCostTotal: number;
  reqCostTotal: number;
  additionalCostTotal: number;
  totalPartsCost: number;
  laborWithVat: number;
  travelWithVat: number;
  grandTotal: number; // billed total
  totalInternalCost: number;
};

export function calculateCostControl(input: CcInput): CcResult {
  const rateCents = (id: string) => toCents(input.rates[id] ?? 0);

  const dates = new Set<string>();
  input.labor.forEach((l) => dates.add(l.workDate));
  input.days.forEach((d) => dates.add(d.workDate));
  input.parts.forEach((p) => p.workDate && dates.add(p.workDate));

  let laborTotalC = 0;
  let travelTotalC = 0;
  const dayResults: CcDayResult[] = [];

  for (const workDate of [...dates].sort()) {
    const laborC = input.labor
      .filter((l) => l.workDate === workDate)
      .reduce((s, l) => s + Math.round((rateCents(l.technicianId) * Math.round(l.hours * 100)) / 100), 0);

    const day = input.days.find((d) => d.workDate === workDate);
    const vehicleCosts = (day && day.vehicleUsed ? day.vehicles : []).map((v) => {
      const sumRate = v.technicianIds.reduce((s, id) => s + rateCents(id), 0);
      const travelLaborC = v.isFar ? sumRate : Math.round(sumRate / 2);
      const fuelC = toCents(v.fuelCost);
      return {
        travelLaborCost: fromCents(travelLaborC),
        fuelCost: fromCents(fuelC),
        travelCost: fromCents(travelLaborC + fuelC),
        _c: travelLaborC + fuelC,
      };
    });
    const travelC = vehicleCosts.reduce((s, v) => s + v._c, 0);

    // Day parts = requisition/external items dated that day. Quotation items are
    // counted once per Cost Control (never inside a day).
    const partsC = input.parts
      .filter((p) => p.source !== 'quotation' && p.workDate === workDate)
      .reduce((s, p) => s + lineTotalCents(p.quantity, p.unitSellPrice), 0);

    laborTotalC += laborC;
    travelTotalC += travelC;
    dayResults.push({
      workDate,
      laborCost: fromCents(laborC),
      travelCost: fromCents(travelC),
      vehicleCosts: vehicleCosts.map(({ _c, ...rest }) => rest),
      partsCost: fromCents(partsC),
      dayTotal: fromCents(withVatCents(laborC) + withVatCents(travelC) + partsC),
    });
  }

  const sumSell = (source: CcPartItem['source']) =>
    input.parts.filter((p) => p.source === source).reduce((s, p) => s + lineTotalCents(p.quantity, p.unitSellPrice), 0);
  const quotationC = sumSell('quotation');
  const reqC = sumSell('requisition');
  const externalC = sumSell('external');
  const partsTotalC = quotationC + reqC + externalC;

  const partsInternalC = input.parts.reduce((s, p) => s + lineTotalCents(p.quantity, p.unitCost), 0);

  return {
    days: dayResults,
    laborTotal: fromCents(laborTotalC),
    travelTotal: fromCents(travelTotalC),
    quotationCostTotal: fromCents(quotationC),
    reqCostTotal: fromCents(reqC),
    additionalCostTotal: fromCents(externalC),
    totalPartsCost: fromCents(partsTotalC),
    laborWithVat: fromCents(withVatCents(laborTotalC)),
    travelWithVat: fromCents(withVatCents(travelTotalC)),
    grandTotal: fromCents(withVatCents(laborTotalC) + withVatCents(travelTotalC) + partsTotalC),
    totalInternalCost: fromCents(partsInternalC + laborTotalC + travelTotalC),
  };
}
