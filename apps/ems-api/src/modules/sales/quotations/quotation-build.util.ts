import { randomUUID } from 'crypto';
import { CreateQuotationDto, ExternalGroupPayloadDto, ExternalPartPayloadDto, QuotationItemPayloadDto } from './dto/create-quotation.dto';

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidLike(v: unknown): v is string {
  return typeof v === 'string' && UUID_SHAPE.test(v);
}

export function bangkokToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
}

function daysInMonth(year: number, month1to12: number): number {
  return new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
}

export function addOneMonth(dateString: string): string {
  const [year, month, day] = dateString.split('-').map(Number);

  let targetYear = year;
  let targetMonth = month + 1;

  if (targetMonth > 12) {
    targetMonth = 1;
    targetYear += 1;
  }

  const targetDay = Math.min(day, daysInMonth(targetYear, targetMonth));
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

export type CtlItemRow = {
  key: string;
  label: string;
  included: boolean;
  cost: number;
  price: number;
  total: number;
  priceOverridden?: boolean;
  note?: unknown;
  days?: unknown;
  technicians?: unknown;
  workingHoursPerDay?: unknown;
  dayDescriptions?: unknown;
  staffCounts?: Record<string, number>;
};

export function buildCtlItems(dto: CreateQuotationDto): CtlItemRow[] {
  if (dto.ctlState && typeof dto.ctlState === 'object') {
    return Object.entries(dto.ctlState).map(([key, row]) => ({
      key,
      label: key,
      included: !!row.included,
      cost: Number(row.cost ?? row.price) || 0,
      price: Number(row.price) || 0,
      total: Number(row.total ?? row.price) || 0,
      priceOverridden: typeof row.priceOverridden === 'boolean' ? row.priceOverridden : undefined,
      note: row.note,
      days: row.days,
      technicians: row.technicians,
      workingHoursPerDay: row.workingHoursPerDay,
      dayDescriptions: row.dayDescriptions,
      staffCounts: row.staffCounts,
    }));
  }

  return (dto.ctlItems ?? []).map((c: Record<string, unknown>, i: number) => ({
    key: String(c.key ?? `ctl_${i}`),
    label: (c.label as string) ?? '',
    included: c.included !== false,
    cost: Number(c.cost) || 0,
    price: Number(c.price) || 0,
    total: Number(c.total ?? c.price) || 0,
    priceOverridden: c.priceOverridden === true ? true : c.priceOverridden === false ? false : undefined,
    note: c.note,
    days: c.days,
    technicians: c.technicians,
    workingHoursPerDay: c.workingHoursPerDay,
    dayDescriptions: c.dayDescriptions,
    staffCounts: c.staffCounts as Record<string, number> | undefined,
  }));
}

export type BuiltStockItem = {
  id?: string;
  itemId: string | null;
  partName: string;
  partNo?: string;
  brand?: string;
  qty: number;
  unit?: string;
  unitPrice: number;
  unitCost: number | null;
  markupPercent: number | null;
  priceIncludesVat: boolean;
};

export type BuiltGroup = {
  clientId: string;
  sourceType: string;
  sourceName: string;
  supplierId: string | null;
  brand: string;
  country: string;
  currency: string;
  exchangeRate: number;
  actualExchangeRate: number | null;
  bufferPercent: number;
  exchangeRateDate: string | null;
  shippingCost: number;
  importTax: number;
  shippingCostFc: number | null;
  importTaxPercent: number | null;
  transferFee: number | null;
  estimatedDelivery: string;
  shippingMethod: string | null;
  warranty: string;
  installationIncluded: boolean;
  containsStockItems: boolean;
  purchaseOrderId: string | null;
  poNumberSnapshot: string | null;
  shipmentRef: string | null;
  sortOrder: number;
  notes?: string;
  parts: BuiltPart[];
};

export type BuiltPart = {
  clientId: string;
  partName: string;
  qty: number;
  unit: string;
  unitCost: number;
  unitCostThb: number;
  markupPercent: number;
  unitPrice: number;
  unitWeight: number;
  hasStockPortion: boolean;
  stockQty: number;
  sortOrder: number;
  importTaxPercent: number;
  importTaxAmount: number;
};

export type BuiltLine = {
  lineType: string;
  itemId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  sortOrder: number;
  unit: string | null;
  brand: string | null;
  partNo: string | null;
  unitCost: number | null;
  unitCostForeign: number | null;
  currency: string;
  exchangeRate: number;
  markupPercent: number | null;
  externalGroupClientId: string | null;
  externalPartClientId: string | null;
  ctlKey: string | null;
  lineNotes: string | null;
  priceIncludesVat: boolean;
};

function ensureId(id: string | undefined): string {
  if (id && /^[0-9a-f-]{36}$/i.test(id)) return id;
  return randomUUID();
}

function quotationQty(part: ExternalPartPayloadDto): number {
  if (!part.hasStockPortion) return part.qty ?? 0;
  return Math.max(0, (part.qty ?? 0) - (part.stockQty ?? 0));
}

function buildStockItems(items: QuotationItemPayloadDto[]): BuiltStockItem[] {
  return items.map((item) => ({
    id: item.id,
    itemId: item.itemId || null,
    partName: item.partName ?? '',
    partNo: item.partNo,
    brand: item.brand,
    qty: item.qty ?? 0,
    unit: item.unit,
    unitPrice: item.unitPrice ?? 0,
    unitCost: item.unitCost != null ? item.unitCost : null,
    markupPercent: item.markupPercent != null ? item.markupPercent : null,
    priceIncludesVat: item.priceIncludesVat ?? true,
  }));
}

export function buildGroupsAndLines(dto: CreateQuotationDto): { groups: BuiltGroup[]; lines: BuiltLine[] } {
  const groups: BuiltGroup[] = [];
  const lines: BuiltLine[] = [];
  let sortOrder = 0;

  const stockItems = buildStockItems(dto.items ?? []);

  for (const item of stockItems) {
    lines.push({
      lineType: 'stock',
      itemId: item.itemId,
      description: String(item.partName || '').trim(),
      quantity: item.qty,
      unitPrice: item.unitPrice,
      sortOrder: sortOrder++,
      unit: item.unit || null,
      brand: item.brand || null,
      partNo: item.partNo || null,
      unitCost: item.unitCost,
      unitCostForeign: null,
      currency: 'THB',
      exchangeRate: 1,
      markupPercent: item.markupPercent,
      externalGroupClientId: null,
      externalPartClientId: null,
      ctlKey: null,
      lineNotes: null,
      priceIncludesVat: item.priceIncludesVat,
    });
  }

  const externalGroups: ExternalGroupPayloadDto[] = dto.externalGroups ?? [];

  externalGroups.forEach((group, gIndex) => {
    const groupClientId = ensureId(group.id);
    const groupParts = group.parts ?? [];

    const parts: BuiltPart[] = groupParts.map((p, pIndex) => ({
      clientId: ensureId(p.id),
      partName: String(p.partName || '').trim(),
      qty: p.qty ?? 0,
      unit: p.unit || '',
      unitCost: p.unitCost || 0,
      unitCostThb: p.unitCostTHB != null ? p.unitCostTHB : p.unitCostThb || 0,
      markupPercent: p.markupPercent != null ? p.markupPercent : 54,
      unitPrice: p.unitPrice || 0,
      unitWeight: p.unitWeight || 0,
      hasStockPortion: !!p.hasStockPortion,
      stockQty: p.hasStockPortion ? p.stockQty || 0 : 0,
      sortOrder: pIndex,
      importTaxPercent: p.importTaxPercent ?? 0,
      importTaxAmount: p.importTaxAmount ?? 0,
    }));

    groups.push({
      clientId: groupClientId,
      sourceType: group.sourceType || 'import',
      sourceName: String(group.sourceName || '').trim(),
      // claude_prompt.txt ("CHANGE 1"): plain passthrough -- whether it's
      // required, and what source_name ends up as, is resolved later in
      // the service (QuotationService.resolveGroupSupplier()), which
      // needs an async database lookup this pure/synchronous build step
      // cannot do.
      supplierId: isUuidLike(group.supplierId) ? group.supplierId : null,
      brand: String(group.brand || '').trim(),
      country: String(group.country || '').trim(),
      currency: group.currency || 'THB',
      exchangeRate: group.exchangeRate && group.exchangeRate > 0 ? group.exchangeRate : 1,
      actualExchangeRate:
        (group.currency ?? 'THB') === 'THB'
          ? 1
          : group.actualExchangeRate && group.actualExchangeRate > 0
            ? group.actualExchangeRate
            : null,
      bufferPercent: group.bufferPercent ?? 5.5,
      exchangeRateDate: group.exchangeRateDate || null,
      shippingCost: group.shippingCost || 0,
      importTax: group.importTax || 0,
      shippingCostFc: group.shippingCostFc != null ? group.shippingCostFc : null,
      importTaxPercent: group.importTaxPercent != null ? group.importTaxPercent : null,
      transferFee: group.transferFee != null ? group.transferFee : null,
      estimatedDelivery: group.estimatedDelivery || '',
      shippingMethod: group.shippingMethod || null,
      warranty: group.warranty || '',
      installationIncluded: !!group.installationIncluded,
      containsStockItems: !!group.containsStockItems,
      purchaseOrderId: group.purchaseOrderId || null,
      poNumberSnapshot: group.poNumberSnapshot || null,
      shipmentRef: group.shipmentRef || null,
      sortOrder: gIndex,
      parts,
    });

    for (const part of groupParts) {
      const qQty = quotationQty(part);
      if (qQty <= 0) continue;

      lines.push({
        lineType: 'external',
        itemId: null,
        description: String(part.partName || '').trim(),
        quantity: qQty,
        unitPrice: part.unitPrice || 0,
        sortOrder: sortOrder++,
        unit: part.unit || null,
        brand: null,
        partNo: null,
        unitCost: part.unitCostTHB != null ? part.unitCostTHB : (part.unitCostThb ?? null),
        unitCostForeign: part.unitCost != null ? part.unitCost : null,
        currency: group.currency || 'THB',
        exchangeRate: group.exchangeRate || 1,
        markupPercent: part.markupPercent != null ? part.markupPercent : null,
        externalGroupClientId: groupClientId,
        externalPartClientId: ensureId(part.id),
        ctlKey: null,
        lineNotes: null,
        priceIncludesVat: true,
      });
    }

    const hasQuotationParts = groupParts.some((p) => quotationQty(p) > 0);

    if (hasQuotationParts && (group.importTax ?? 0) > 0 && (group.sourceType ?? 'import') === 'import') {
      lines.push({
        lineType: 'import_tax',
        itemId: null,
        description: 'Import Tax',
        quantity: 1,
        unitPrice: group.importTax ?? 0,
        sortOrder: sortOrder++,
        unit: null,
        brand: null,
        partNo: null,
        unitCost: group.importTax ?? 0,
        unitCostForeign: null,
        currency: 'THB',
        exchangeRate: 1,
        markupPercent: null,
        externalGroupClientId: groupClientId,
        externalPartClientId: null,
        ctlKey: null,
        lineNotes: null,
        priceIncludesVat: true,
      });
    }

    if (hasQuotationParts && (group.shippingCost ?? 0) > 0) {
      const origin = (group.country || group.sourceName || 'External').trim();

      lines.push({
        lineType: 'shipping',
        itemId: null,
        description: 'Estimated Shipping Cost (From ' + origin + ')',
        quantity: 1,
        unitPrice: 0,
        sortOrder: sortOrder++,
        unit: null,
        brand: null,
        partNo: null,
        unitCost: group.shippingCost ?? 0,
        unitCostForeign: null,
        currency: 'THB',
        exchangeRate: 1,
        markupPercent: null,
        externalGroupClientId: groupClientId,
        externalPartClientId: null,
        ctlKey: null,
        lineNotes: 'Customer amount on quotations.shipping_total',
        priceIncludesVat: true,
      });
    }
  });

  const ctlItems = buildCtlItems(dto);

  for (const ctl of ctlItems) {
    if (!ctl.included || !(ctl.price > 0)) continue;

    const notes: string[] = [];
    if (ctl.note) notes.push(String(ctl.note));

    if (ctl.key === 'labour' && ctl.days != null) {
      notes.push(`${ctl.days} Day / ${(ctl.technicians as number | undefined) ?? 1} Technicians`);

      const dayDescriptions = (ctl.dayDescriptions as unknown[] | undefined) ?? [];
      dayDescriptions.forEach((description) => {
        if (typeof description === 'string' && description.trim()) notes.push(description.trim());
      });
    }

    lines.push({
      lineType: 'ctl',
      itemId: null,
      description: ctl.label || ctl.key,
      quantity: 1,
      unitPrice: ctl.total != null ? ctl.total : ctl.price,
      sortOrder: sortOrder++,
      unit: null,
      brand: null,
      partNo: null,
      unitCost: null,
      unitCostForeign: null,
      currency: 'THB',
      exchangeRate: 1,
      markupPercent: null,
      externalGroupClientId: null,
      externalPartClientId: null,
      ctlKey: ctl.key || null,
      lineNotes: notes.length ? notes.join('\n') : null,
      priceIncludesVat: true,
    });
  }

  return { groups, lines };
}

export type ComputedQuotationFields = {
  issueDate: string;
  validUntil: string;
  ctlItems: CtlItemRow[];
  built: { groups: BuiltGroup[]; lines: BuiltLine[] };
  partsSubtotal: number;
  shippingTotal: number;
  importTaxTotal: number;
  ctlTotal: number;
  discountValue: number;
  discountAmount: number;
  total: number;
};

export function computeQuotationFields(dto: CreateQuotationDto): ComputedQuotationFields {
  const ctlItems = buildCtlItems(dto);
  const built = buildGroupsAndLines(dto);

  const partsSubtotal = Number(dto.totals?.subtotal) || 0;
  const shippingTotal = Number(dto.totals?.shippingTotal) || 0;
  const importTaxTotal = Number(dto.totals?.importTaxTotal) || 0;
  const ctlTotal = Number(dto.totals?.ctlTotal) || 0;
  const discountValue = Number(dto.discountPercent) || 0;
  const discountAmount = Math.round(partsSubtotal * (discountValue / 100) * 100) / 100;
  const total = Math.round((partsSubtotal - discountAmount + shippingTotal + importTaxTotal + ctlTotal) * 100) / 100;

  const issueDate = dto.quotationDate || bangkokToday();
  const validUntil = addOneMonth(issueDate);

  return {
    issueDate,
    validUntil,
    ctlItems,
    built,
    partsSubtotal,
    shippingTotal,
    importTaxTotal,
    ctlTotal,
    discountValue,
    discountAmount,
    total,
  };
}
