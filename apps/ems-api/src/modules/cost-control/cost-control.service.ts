import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { calculateCostControl, type CcDay, type CcLaborEntry, type CcPartItem } from './cost-control-calculator';

type PartRow = {
  id: string | null;
  source: 'quotation' | 'requisition' | 'external';
  sourceRefId: string | null;
  quotationId: string | null;
  workDate: string | null;
  itemName: string;
  quantity: number;
  unit: string | null;
  unitCost: number;
  unitSellPrice: number;
};

const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
const BKK_DATE = (col: string) => `((${col} AT TIME ZONE 'Asia/Bangkok')::date)::text`;

@Injectable()
export class CostControlService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  // GET: saved Cost Control when one exists, otherwise a live-assembled starting
  // point. Read-only: nothing is written here.
  async get(workOrderId: string) {
    const [wo] = await this.dataSource.query(
      `SELECT wo.id, wo.number, wo.job_code, wo.title, wo.project_id, p.name AS project_name, p.port_name
       FROM operations.work_orders wo JOIN projects.projects p ON p.id = wo.project_id
       WHERE wo.id = $1`,
      [workOrderId],
    );
    if (!wo) throw new NotFoundException('Work order not found');

    const [saved] = await this.dataSource.query(
      `SELECT id, status, submitted_at, approved_at FROM operations.cost_controls WHERE work_order_id = $1`,
      [workOrderId],
    );

    const warnings: string[] = [];
    const location = await this.resolveLocation(wo.port_name);
    if (wo.port_name && !location) warnings.push(`Project location "${wo.port_name}" is not in the location master; choose one manually.`);

    const data = saved ? await this.loadSaved(saved.id) : await this.assemble(wo, warnings);

    const names = await this.technicianNames(Object.keys(data.rates));
    const result = calculateCostControl({
      rates: data.rates,
      labor: data.labor,
      days: data.days,
      parts: data.parts.map(this.toCalcPart),
    });

    const byDay = new Map(result.days.map((d) => [d.workDate, d]));
    return {
      workOrder: { id: wo.id, number: wo.number, jobCode: wo.job_code, title: wo.title, projectId: wo.project_id, projectName: wo.project_name },
      persisted: !!saved,
      status: saved ? saved.status : 'draft',
      defaultLocation: location,
      technicians: Object.entries(data.rates).map(([id, hourlyRate]) => ({
        id,
        name: names.get(id) ?? null,
        hourlyRate,
        isOverridden: data.overridden.has(id),
      })),
      days: [...new Set([...data.labor.map((l) => l.workDate), ...data.days.map((d) => d.workDate)])].sort().map((workDate) => ({
        workDate,
        labor: data.labor.filter((l) => l.workDate === workDate),
        vehicleUsed: data.days.find((d) => d.workDate === workDate)?.vehicleUsed ?? false,
        vehicles: data.days.find((d) => d.workDate === workDate)?.vehicles ?? [],
        ...byDay.get(workDate),
      })),
      parts: {
        quotation: this.withTotals(data.parts, 'quotation'),
        requisition: this.withTotals(data.parts, 'requisition'),
        external: this.withTotals(data.parts, 'external'),
      },
      totals: {
        laborTotal: result.laborTotal,
        travelTotal: result.travelTotal,
        quotationCostTotal: result.quotationCostTotal,
        reqCostTotal: result.reqCostTotal,
        additionalCostTotal: result.additionalCostTotal,
        totalPartsCost: result.totalPartsCost,
        laborWithVat: result.laborWithVat,
        travelWithVat: result.travelWithVat,
        grandTotal: result.grandTotal,
        totalInternalCost: result.totalInternalCost,
      },
      warnings,
    };
  }

  private toCalcPart = (p: PartRow): CcPartItem => ({
    source: p.source,
    workDate: p.workDate,
    quantity: p.quantity,
    unitCost: p.unitCost,
    unitSellPrice: p.unitSellPrice,
  });

  private withTotals(parts: PartRow[], source: PartRow['source']) {
    return parts
      .filter((p) => p.source === source)
      .map((p) => ({
        ...p,
        lineSellTotal: Math.round(Math.round(p.quantity * 1000) * Math.round(p.unitSellPrice * 100) / 1000) / 100,
      }));
  }

  private async resolveLocation(portName: string | null) {
    if (!portName || !portName.trim()) return null;
    const [row] = await this.dataSource.query(
      `SELECT id, name, default_is_far AS "isFar", default_fuel_cost::float8 AS "fuelCost"
       FROM operations.cost_control_locations
       WHERE is_active AND (lower(name) = lower(btrim($1)) OR EXISTS (SELECT 1 FROM unnest(aliases) a WHERE lower(a) = lower(btrim($1))))
       LIMIT 1`,
      [portName],
    );
    return row ?? null;
  }

  private async technicianNames(ids: string[]): Promise<Map<string, string | null>> {
    if (!ids.length) return new Map();
    const rows = await this.dataSource.query(`SELECT id, name FROM core.users WHERE id = ANY($1::uuid[])`, [ids]);
    return new Map(rows.map((r: { id: string; name: string | null }) => [r.id, r.name]));
  }

  // --- saved Cost Control ---
  private async loadSaved(costControlId: string) {
    const techs = await this.dataSource.query(
      `SELECT technician_id, hourly_rate::float8 AS rate, is_overridden FROM operations.cost_control_technicians WHERE cost_control_id = $1`,
      [costControlId],
    );
    const rates: Record<string, number> = {};
    const overridden = new Set<string>();
    for (const t of techs) {
      rates[t.technician_id] = t.rate;
      if (t.is_overridden) overridden.add(t.technician_id);
    }

    const labor: CcLaborEntry[] = (
      await this.dataSource.query(
        `SELECT work_date::text AS "workDate", technician_id AS "technicianId", hours::float8 AS hours, description
         FROM operations.cost_control_labor_entries WHERE cost_control_id = $1 AND NOT is_excluded ORDER BY work_date`,
        [costControlId],
      )
    ).map((r: CcLaborEntry) => r);

    const dayRows = await this.dataSource.query(
      `SELECT id, work_date::text AS "workDate", vehicle_used AS "vehicleUsed" FROM operations.cost_control_days WHERE cost_control_id = $1`,
      [costControlId],
    );
    const days: CcDay[] = [];
    for (const d of dayRows) {
      const vs = await this.dataSource.query(
        `SELECT v.id, v.is_far AS "isFar", v.fuel_cost::float8 AS "fuelCost", v.location_name AS "locationName",
                COALESCE(array_agg(vt.technician_id) FILTER (WHERE vt.technician_id IS NOT NULL), '{}') AS "technicianIds"
         FROM operations.cost_control_vehicles v
         LEFT JOIN operations.cost_control_vehicle_technicians vt ON vt.vehicle_id = v.id
         WHERE v.cost_control_day_id = $1 GROUP BY v.id ORDER BY v.sort_order`,
        [d.id],
      );
      days.push({ workDate: d.workDate, vehicleUsed: d.vehicleUsed, vehicles: vs });
    }

    const parts: PartRow[] = (
      await this.dataSource.query(
        `SELECT id, source, source_ref_id AS "sourceRefId", quotation_id AS "quotationId", work_date::text AS "workDate",
                item_name AS "itemName", quantity::float8 AS quantity, unit, unit_cost::float8 AS "unitCost",
                unit_sell_price::float8 AS "unitSellPrice"
         FROM operations.cost_control_part_items WHERE cost_control_id = $1 AND NOT is_excluded ORDER BY source, item_name`,
        [costControlId],
      )
    ).map((r: PartRow) => r);

    return { rates, overridden, labor, days, parts };
  }

  // --- live assembly from the system ---
  private async assemble(wo: { id: string; project_id: string }, warnings: string[]) {
    // Hours: technician_reports first; a work session is used only when that
    // technician has no report that day and no report already points at the session.
    const reports = await this.dataSource.query(
      `SELECT ${BKK_DATE('date')} AS "workDate", technician_id AS "technicianId",
              SUM(hours_worked)::float8 AS hours, string_agg(work_description, E'\\n') AS description,
              (array_agg(labor_rate ORDER BY date DESC))[1]::float8 AS rate
       FROM operations.technician_reports
       WHERE work_order_id = $1 AND technician_id IS NOT NULL AND hours_worked IS NOT NULL
       GROUP BY 1, 2`,
      [wo.id],
    );
    const sessions = await this.dataSource.query(
      `SELECT ${BKK_DATE('s.check_in_at')} AS "workDate", s.user_id AS "technicianId",
              ROUND(SUM(s.duration_minutes) / 60.0, 2)::float8 AS hours, string_agg(s.notes, E'\\n') AS description
       FROM hr.work_sessions s
       WHERE s.work_order_id = $1 AND s.check_out_at IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM operations.technician_reports r WHERE r.work_session_id = s.id)
       GROUP BY 1, 2`,
      [wo.id],
    );

    const labor: CcLaborEntry[] = reports.map((r: CcLaborEntry) => ({ workDate: r.workDate, technicianId: r.technicianId, hours: num(r.hours), description: r.description }));
    const reported = new Set(labor.map((l) => `${l.workDate}|${l.technicianId}`));
    for (const s of sessions) {
      if (reported.has(`${s.workDate}|${s.technicianId}`)) continue;
      labor.push({ workDate: s.workDate, technicianId: s.technicianId, hours: num(s.hours), description: s.description });
    }

    const rates: Record<string, number> = {};
    for (const r of reports) if (r.rate !== null) rates[r.technicianId] = r.rate;
    const missing = [...new Set(labor.map((l) => l.technicianId))].filter((id) => rates[id] === undefined);
    if (missing.length) {
      const emp = await this.dataSource.query(
        `SELECT user_id, hourly_cost_rate::float8 AS rate FROM core.employees WHERE user_id = ANY($1::uuid[])`,
        [missing],
      );
      for (const e of emp) if (e.rate !== null) rates[e.user_id] = e.rate;
      for (const id of missing) {
        if (rates[id] === undefined) {
          rates[id] = 0;
          warnings.push(`Technician ${id} has no hourly rate (no report rate, no employee hourly_cost_rate); defaulted to 0.`);
        }
      }
    }

    const parts: PartRow[] = [];

    const qLines = await this.dataSource.query(
      `SELECT q.id AS "quotationId", q.number, q.currency, l.id AS "lineId", l.description, l.quantity::float8 AS quantity,
              l.unit, COALESCE(l.unit_cost, 0)::float8 AS "unitCost", l.unit_price::float8 AS "unitSellPrice"
       FROM operations.work_order_quotations woq
       JOIN sales.quotations q ON q.id = woq.quotation_id
       JOIN sales.quotation_lines l ON l.quotation_id = q.id
       WHERE woq.work_order_id = $1 ORDER BY q.number, l.sort_order`,
      [wo.id],
    );
    const skippedQuotes = new Set<string>();
    for (const l of qLines) {
      if (String(l.currency).trim() !== 'THB') {
        skippedQuotes.add(l.number);
        continue;
      }
      parts.push({ id: null, source: 'quotation', sourceRefId: l.lineId, quotationId: l.quotationId, workDate: null, itemName: l.description, quantity: l.quantity, unit: l.unit, unitCost: l.unitCost, unitSellPrice: l.unitSellPrice });
    }
    for (const n of skippedQuotes) warnings.push(`Quotation ${n} is not in THB and no exchange rate source is defined; its items were not included.`);

    const jobParts = await this.dataSource.query(
      `SELECT jp.id, jp.part_name, jp.unit, jp.quantity_used::float8 AS quantity, jp.unit_cost::float8 AS "unitCost",
              jp.unit_sell_price::float8 AS "unitSellPrice",
              ${BKK_DATE('COALESCE(jp.used_at, jp.issued_at, jp.requested_at, jp.created_at)')} AS "workDate"
       FROM operations.job_parts jp
       WHERE (jp.work_order_id = $1 OR jp.technician_report_id IN (SELECT id FROM operations.technician_reports WHERE work_order_id = $1))
         AND jp.status NOT IN ('planned', 'cancelled') AND jp.quantity_used > 0
       ORDER BY jp.part_name`,
      [wo.id],
    );
    for (const j of jobParts) {
      parts.push({ id: null, source: 'requisition', sourceRefId: j.id, quotationId: null, workDate: j.workDate, itemName: j.part_name, quantity: j.quantity, unit: j.unit, unitCost: j.unitCost, unitSellPrice: j.unitSellPrice });
    }

    const poLines = await this.dataSource.query(
      `SELECT po.number, po.currency, pol.id, pol.description, pol.quantity::float8 AS quantity, pol.unit_price::float8 AS price,
              ${BKK_DATE('po.order_date::timestamptz')} AS "workDate"
       FROM procurement.purchase_orders po JOIN procurement.purchase_order_lines pol ON pol.purchase_order_id = po.id
       WHERE po.project_id = $1 AND po.status NOT IN ('draft', 'cancelled') ORDER BY po.number`,
      [wo.project_id],
    );
    const skippedPo = new Set<string>();
    for (const p of poLines) {
      if (String(p.currency).trim() !== 'THB') {
        skippedPo.add(p.number);
        continue;
      }
      // Default sell price = PO unit price (no markup source exists); the user edits it.
      parts.push({ id: null, source: 'external', sourceRefId: p.id, quotationId: null, workDate: p.workDate, itemName: p.description, quantity: p.quantity, unit: null, unitCost: p.price, unitSellPrice: p.price });
    }
    for (const n of skippedPo) warnings.push(`PO ${n} is not in THB and no exchange rate source is defined; its lines were not included.`);
    if (poLines.length) warnings.push('PO lines are project-level (purchase_orders.project_id), not work-order-level; all non-draft POs of the project were pulled.');

    return { rates, overridden: new Set<string>(), labor, days: [] as CcDay[], parts };
  }
}
