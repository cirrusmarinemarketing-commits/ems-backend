import { CreateQuotationDto } from './dto/create-quotation.dto';

export const PART_OR_LABOUR_REQUIRED_ERROR = 'At least one Part or Labour is required';

const CTL_COST_ROW_KEYS = new Set(['consumable', 'traveling', 'gasoline', 'labour']);

export function hasQuotationPart(dto: Pick<CreateQuotationDto, 'items' | 'externalGroups'>): boolean {
  const hasCataloguePart = (dto.items ?? []).length > 0;
  const hasSupplierPart = (dto.externalGroups ?? []).some((group) =>
    (group.parts ?? []).some((part) => Number(part.qty) > 0),
  );

  return hasCataloguePart || hasSupplierPart;
}

export function hasPricedCtlCost(ctlItems: unknown): boolean {
  if (!Array.isArray(ctlItems)) return false;

  return ctlItems.some((value: unknown) => isPricedCtlCost(value));
}

export function hasPricedCtlCostInPayload(
  dto: Pick<CreateQuotationDto, 'ctlState' | 'ctlItems'>,
): boolean {
  if (dto.ctlState && typeof dto.ctlState === 'object') {
    return Object.entries(dto.ctlState).some(([key, value]) => isPricedCtlCost(value, key));
  }

  return hasPricedCtlCost(dto.ctlItems);
}

function isPricedCtlCost(value: unknown, key?: string): boolean {
  if (value === null || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  const rowKey = key ?? (typeof item.key === 'string' ? item.key : '');
  return CTL_COST_ROW_KEYS.has(rowKey) && item.included === true && Number(item.price) > 0;
}
