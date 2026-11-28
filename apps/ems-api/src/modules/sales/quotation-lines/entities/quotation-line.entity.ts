import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Matches sales.quotation_line_type live (pg_enum, 2026-10-08): stock,
// external, shipping, import_tax, ctl, other.
export enum QuotationLineType {
  STOCK = 'stock',
  EXTERNAL = 'external',
  SHIPPING = 'shipping',
  IMPORT_TAX = 'import_tax',
  CTL = 'ctl',
  OTHER = 'other',
}

// Maps to sales.quotation_lines, re-verified column-by-column against the
// live V19 catalog (2026-10-08) -- previously only 8 of the real 24 columns
// were mapped here, silently unable to represent a stock/external/CTL line
// distinction, VAT-inclusion, or any group/part linkage. `total` really is
// `GENERATED ALWAYS AS (quantity * unit_price) STORED` (confirmed via
// information_schema.columns.is_generated), so it's read-only here
// (insert: false, update: false); every write re-fires
// sales.quotation_lines_after_change, but that trigger only ever does
// `quotations.subtotal = quotations.parts_subtotal` on the parent row -- it
// does NOT derive parts_subtotal (or anything else) from these line rows, so
// whoever inserts lines must also set the parent's parts_subtotal itself
// (see the reference app, quotations/backend, services/saveQuotation.js).
@Entity({ name: 'quotation_lines', schema: 'sales' })
export class QuotationLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'quotation_id', type: 'uuid' })
  quotationId: string;

  @Column({ name: 'item_id', type: 'uuid', nullable: true })
  itemId: string | null;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2 })
  unitPrice: string;

  @Column({ name: 'total', type: 'numeric', precision: 14, scale: 2, nullable: true, insert: false, update: false })
  total: string | null;

  @Column({ name: 'sort_order', type: 'int' })
  sortOrder: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'line_type', type: 'enum', enum: QuotationLineType, enumName: 'quotation_line_type', default: QuotationLineType.STOCK })
  lineType: QuotationLineType;

  @Column({ name: 'unit', type: 'text', nullable: true })
  unit: string | null;

  @Column({ name: 'brand', type: 'text', nullable: true })
  brand: string | null;

  @Column({ name: 'part_no', type: 'text', nullable: true })
  partNo: string | null;

  @Column({ name: 'unit_cost', type: 'numeric', precision: 14, scale: 2, nullable: true })
  unitCost: string | null;

  @Column({ name: 'unit_cost_foreign', type: 'numeric', precision: 14, scale: 2, nullable: true })
  unitCostForeign: string | null;

  @Column({ name: 'currency', type: 'char', length: 3, nullable: true })
  currency: string | null;

  @Column({ name: 'exchange_rate', type: 'numeric', precision: 18, scale: 8, nullable: true })
  exchangeRate: string | null;

  @Column({ name: 'markup_percent', type: 'numeric', precision: 8, scale: 2, nullable: true })
  markupPercent: string | null;

  @Column({ name: 'external_group_id', type: 'uuid', nullable: true })
  externalGroupId: string | null;

  @Column({ name: 'external_part_id', type: 'uuid', nullable: true })
  externalPartId: string | null;

  @Column({ name: 'ctl_key', type: 'text', nullable: true })
  ctlKey: string | null;

  @Column({ name: 'line_notes', type: 'text', nullable: true })
  lineNotes: string | null;

  @Column({ name: 'price_includes_vat', type: 'boolean', default: true })
  priceIncludesVat: boolean;
}
