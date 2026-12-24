import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateCostControl, lineTotalCents, withVatCents } from './cost-control-calculator';

// Hand-computed from the spec formulas.
// Rates: A=300, B=250. Day1: A 8h, B 8h -> labor 2400 + 2000 = 4400.
// Day1 vehicle (A+B, near): (300+250)/2 = 275 + fuel 0 = 275.
// Day2: A 4h = 1200; vehicle (A, far): 300 + fuel 500 = 800.
test('labor, travel (near/far) and per-day totals', () => {
  const r = calculateCostControl({
    rates: { A: 300, B: 250 },
    labor: [
      { workDate: '2026-12-01', technicianId: 'A', hours: 8 },
      { workDate: '2026-12-01', technicianId: 'B', hours: 8 },
      { workDate: '2026-12-02', technicianId: 'A', hours: 4 },
    ],
    days: [
      { workDate: '2026-12-01', vehicleUsed: true, vehicles: [{ technicianIds: ['A', 'B'], isFar: false, fuelCost: 0 }] },
      { workDate: '2026-12-02', vehicleUsed: true, vehicles: [{ technicianIds: ['A'], isFar: true, fuelCost: 500 }] },
    ],
    parts: [],
  });
  assert.equal(r.days[0].laborCost, 4400);
  assert.equal(r.days[0].travelCost, 275);
  assert.equal(r.days[1].laborCost, 1200);
  assert.equal(r.days[1].travelCost, 800);
  assert.equal(r.laborTotal, 5600);
  assert.equal(r.travelTotal, 1075);
  assert.equal(r.laborWithVat, 5992); // 5600 x 1.07
  assert.equal(r.travelWithVat, 1150.25); // 1075 x 1.07
  assert.equal(r.grandTotal, 7142.25);
  assert.equal(r.totalInternalCost, 6675); // 5600 + 1075, no parts
});

test('vehicleUsed=false ignores vehicles', () => {
  const r = calculateCostControl({
    rates: { A: 300 },
    labor: [{ workDate: '2026-12-01', technicianId: 'A', hours: 1 }],
    days: [{ workDate: '2026-12-01', vehicleUsed: false, vehicles: [{ technicianIds: ['A'], isFar: true, fuelCost: 999 }] }],
    parts: [],
  });
  assert.equal(r.travelTotal, 0);
});

test('parts: no VAT on parts; quotation counted once, not inside a day', () => {
  const r = calculateCostControl({
    rates: {},
    labor: [],
    days: [],
    parts: [
      { source: 'quotation', workDate: null, quantity: 2, unitCost: 80, unitSellPrice: 100 },
      { source: 'requisition', workDate: '2026-12-01', quantity: 1.5, unitCost: 10, unitSellPrice: 20 },
      { source: 'external', workDate: '2026-12-01', quantity: 3, unitCost: 5, unitSellPrice: 7.5 },
    ],
  });
  assert.equal(r.quotationCostTotal, 200);
  assert.equal(r.reqCostTotal, 30);
  assert.equal(r.additionalCostTotal, 22.5);
  assert.equal(r.totalPartsCost, 252.5);
  assert.equal(r.grandTotal, 252.5);
  assert.equal(r.days[0].partsCost, 52.5);
  assert.equal(r.totalInternalCost, 160 + 15 + 15); // qty x unitCost
});

test('rounding is exact in satang (no float drift)', () => {
  assert.equal(lineTotalCents(3, 0.1), 30);
  assert.equal(lineTotalCents(1.005, 100), 10050);
  assert.equal(withVatCents(10000), 10700);
  assert.equal(withVatCents(33), 35); // 0.33 x 1.07 = 0.3531 -> 0.35
  const r = calculateCostControl({ rates: { A: 0.1 }, labor: [{ workDate: 'd', technicianId: 'A', hours: 3 }], days: [], parts: [] });
  assert.equal(r.laborTotal, 0.3);
});
