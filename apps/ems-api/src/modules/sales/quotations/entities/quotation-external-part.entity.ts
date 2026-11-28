import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// New this round: no entity existed at all for
// sales.quotation_external_parts before -- mapped column-by-column against
// the live V19 catalog (2026-10-08). FK: group_id ->
// sales.quotation_external_groups(id) ON DELETE CASCADE. price_before_vat/
// vat_rate/vat_amount are nullable live, despite the reference app
// (quotations/backend, services/saveQuotation.js) always computing and
// writing a value for all three on every insert.
@Entity({ name: 'quotation_external_parts', schema: 'sales' })
export class QuotationExternalPart {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'group_id', type: 'uuid' })
  groupId: string;

  @Column({ name: 'part_name', type: 'text' })
  partName: string;

  @Column({ name: 'qty', type: 'numeric', precision: 12, scale: 3 })
  qty: string;

  @Column({ name: 'unit', type: 'text', default: '' })
  unit: string;

  @Column({ name: 'unit_cost', type: 'numeric', precision: 14, scale: 2, default: 0 })
  unitCost: string;

  @Column({ name: 'unit_cost_thb', type: 'numeric', precision: 14, scale: 2, default: 0 })
  unitCostThb: string;

  @Column({ name: 'markup_percent', type: 'numeric', precision: 8, scale: 2, default: 54 })
  markupPercent: string;

  @Column({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2, default: 0 })
  unitPrice: string;

  @Column({ name: 'unit_weight', type: 'numeric', precision: 12, scale: 3, default: 0 })
  unitWeight: string;

  @Column({ name: 'has_stock_portion', type: 'boolean', default: false })
  hasStockPortion: boolean;

  @Column({ name: 'stock_qty', type: 'numeric', precision: 12, scale: 3, default: 0 })
  stockQty: string;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  // price_before_vat/vat_rate/vat_amount are unconstrained `numeric` live
  // (no precision/scale in the DDL) -- confirmed via information_schema,
  // deliberately not given a precision/scale here to match.
  @Column({ name: 'price_before_vat', type: 'numeric', nullable: true })
  priceBeforeVat: string | null;

  @Column({ name: 'vat_rate', type: 'numeric', nullable: true })
  vatRate: string | null;

  @Column({ name: 'vat_amount', type: 'numeric', nullable: true })
  vatAmount: string | null;

  @Column({ name: 'location', type: 'text', nullable: true })
  location: string | null;

  @Column({ name: 'import_tax_percent', type: 'numeric', precision: 6, scale: 2, nullable: true })
  importTaxPercent: string | null;

  @Column({ name: 'import_tax_amount', type: 'numeric', precision: 14, scale: 2, nullable: true })
  importTaxAmount: string | null;
}
