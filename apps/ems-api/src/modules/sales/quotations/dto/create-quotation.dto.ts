import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  Validate,
  ValidateNested,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export enum QuotationStatus {
  DRAFT = 'draft',
  SENT = 'sent',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

export class QuotationItemPayloadDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsUuidLike()
  itemId?: string;

  @IsOptional()
  @IsString()
  partName?: string;

  @IsOptional()
  @IsString()
  originalPartName?: string;

  @IsOptional()
  @IsString()
  partNo?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsNumber()
  qty?: number;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsNumber()
  unitPrice?: number;

  @IsOptional()
  @IsNumber()
  originalUnitPrice?: number;

  @IsOptional()
  @IsNumber()
  unitPriceEntered?: number;

  @IsOptional()
  @IsNumber()
  lineTotal?: number;

  @IsOptional()
  @IsNumber()
  unitCost?: number;

  @IsOptional()
  @IsNumber()
  markupPercent?: number;

  @IsOptional()
  @IsBoolean()
  priceIncludesVat?: boolean;
}

export class ExternalPartPayloadDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  partName: string;

  @IsNumber()
  qty: number;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsNumber()
  unitCost?: number;

  @IsOptional()
  @IsNumber()
  markupPercent?: number;

  @IsOptional()
  @IsNumber()
  unitPrice?: number;

  @IsOptional()
  @IsNumber()
  unitWeight?: number;

  @IsOptional()
  @IsBoolean()
  hasStockPortion?: boolean;

  @IsOptional()
  @IsNumber()
  stockQty?: number;

  @IsOptional()
  @IsNumber()
  unitCostTHB?: number;

  @IsOptional()
  @IsNumber()
  unitCostThb?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  @Max(100)
  importTaxPercent?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  importTaxAmount?: number;
}

export class ExternalGroupPayloadDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsOptional()
  @IsIn(['import', 'local_supplier', 'local_purchase'])
  sourceType?: string;

  @IsString()
  sourceName: string;

  // claude_prompt.txt ("CHANGE 1: Link the supplier of an external group
  // to procurement.suppliers by id"), item 4: optional at the DTO layer
  // on purpose -- whether it is actually REQUIRED depends on whether this
  // payload entry is a brand-new group or an update to an existing one
  // whose supplier_id is already NULL, which only the service can know
  // (it has to look at what already exists in the database for this
  // quotation). See QuotationService.resolveGroupSupplier().
  @IsOptional()
  @IsUuidLike()
  supplierId?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExternalPartPayloadDto)
  parts?: ExternalPartPayloadDto[];

  @IsOptional()
  @IsNumber()
  shippingCost?: number;

  @IsOptional()
  @IsNumber()
  importTax?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  shippingCostFc?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  @Max(100)
  importTaxPercent?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  transferFee?: number;

  @IsOptional()
  @IsString()
  estimatedDelivery?: string;

  // Optional shipping method code; null/empty means not specified
  @IsOptional()
  @IsIn(['air', 'sea', 'rail', 'road', 'courier', ''])
  shippingMethod?: string | null;

  @IsOptional()
  @IsString()
  warranty?: string;

  @IsOptional()
  @IsBoolean()
  installationIncluded?: boolean;

  @IsOptional()
  @IsBoolean()
  containsStockItems?: boolean;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsNumber()
  exchangeRate?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  @Max(500)
  bufferPercent?: number;

  @IsOptional()
  @IsDateString()
  exchangeRateDate?: string;

  @IsOptional()
  @IsUuidLike()
  purchaseOrderId?: string;

  @IsOptional()
  @IsString()
  poNumberSnapshot?: string;

  @IsOptional()
  @IsString()
  shipmentRef?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  actualExchangeRate?: number;
}

export class CtlRowStateDto {
  @IsOptional()
  @IsBoolean()
  priceOverridden?: boolean;

  @IsOptional()
  @IsBoolean()
  included?: boolean;

  @IsOptional()
  @IsNumber()
  cost?: number;

  @IsOptional()
  @IsNumber()
  price?: number;

  @IsOptional()
  @IsNumber()
  total?: number;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsNumber()
  days?: number;

  @IsOptional()
  @IsNumber()
  technicians?: number;

  @IsOptional()
  @IsNumber()
  workingHoursPerDay?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dayDescriptions?: string[];

  @IsOptional()
  @IsObject()
  staffCounts?: Record<string, number>;
}

@ValidatorConstraint({ name: 'isCtlPriceOverrideMarkerMap', async: false })
class IsCtlPriceOverrideMarkerMap implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return true;
    return Object.values(value as Record<string, unknown>).every((row) => {
      if (row === null || typeof row !== 'object' || Array.isArray(row)) return true;
      const marker = (row as Record<string, unknown>).priceOverridden;
      return marker === undefined || typeof marker === 'boolean';
    });
  }

  defaultMessage(): string {
    return 'priceOverridden must be a boolean when provided';
  }
}

@ValidatorConstraint({ name: 'isCtlDayDescriptionsMap', async: false })
class IsCtlDayDescriptionsMap implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return true;
    return Object.values(value as Record<string, unknown>).every((row) => {
      if (row === null || typeof row !== 'object' || Array.isArray(row)) return true;
      const descriptions = (row as Record<string, unknown>).dayDescriptions;
      return descriptions === undefined || (
        Array.isArray(descriptions) && descriptions.every((description) => typeof description === 'string')
      );
    });
  }

  defaultMessage(): string {
    return 'dayDescriptions must be an array of strings when provided';
  }
}

export class QuotationTotalsPayloadDto {
  @IsOptional()
  @IsNumber()
  subtotal?: number;

  @IsOptional()
  @IsNumber()
  discountAmount?: number;

  @IsOptional()
  @IsNumber()
  shippingTotal?: number;

  @IsOptional()
  @IsNumber()
  importTaxTotal?: number;

  @IsOptional()
  @IsNumber()
  ctlTotal?: number;

  @IsOptional()
  @IsNumber()
  totalExcVat?: number;

  @IsOptional()
  @IsNumber()
  vat?: number;

  @IsOptional()
  @IsNumber()
  totalDue?: number;
}

export class CreateQuotationDto {
  @IsOptional()
  @IsDateString()
  quotationDate?: string;

  @IsOptional()
  @IsString()
  quotationNo?: string;

  @IsOptional()
  @IsString()
  clientId?: string;

  @IsString()
  @IsNotEmpty()
  customerName: string;

  @IsOptional()
  @IsString()
  projectName?: string;

  @IsOptional()
  @IsUuidLike()
  projectId?: string;

  @IsOptional()
  @IsUuidLike()
  vesselId?: string;

  @IsOptional()
  @IsString()
  jobDescription?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsDateString()
  validUntil?: string;

  // Implement -- Quotation Permissions & Accepted Immutability, §6:
  // removed. The server always creates (and replace()s) with a fixed
  // status -- never a client-supplied one -- so this field has no effect
  // to validate. With it gone, the global ValidationPipe's
  // `forbidNonWhitelisted: true` (main.ts) now rejects any request body
  // that still sends `status` here, rather than silently ignoring it.

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuotationItemPayloadDto)
  items?: QuotationItemPayloadDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExternalGroupPayloadDto)
  externalGroups?: ExternalGroupPayloadDto[];

  @IsOptional()
  @IsArray()
  ctlItems?: unknown[];

  @IsOptional()
  @IsObject()
  @Validate(IsCtlPriceOverrideMarkerMap)
  @Validate(IsCtlDayDescriptionsMap)
  ctlState?: Record<string, CtlRowStateDto>;

  @IsOptional()
  @IsNumber()
  discountPercent?: number;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  terms?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => QuotationTotalsPayloadDto)
  totals?: QuotationTotalsPayloadDto;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(0)
  @Max(100)
  importTaxPercent?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(0)
  importTaxAmount?: number;

  @IsOptional()
  @IsUuidLike()
  companyId?: string;
}
