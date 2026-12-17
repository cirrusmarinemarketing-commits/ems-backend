import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Matches sales.external_source_type live (pg_enum, 2026-10-08): import,
// local_supplier, local_purchase.
export enum ExternalSourceType {
  IMPORT = 'import',
  LOCAL_SUPPLIER = 'local_supplier',
  LOCAL_PURCHASE = 'local_purchase',
}

// New this round (V19 vs V18): no entity existed at all for
// sales.quotation_external_groups before -- mapped column-by-column against
// the live V19 catalog (2026-10-08). `brand` is new in V19 itself (absent
// from schema_dump_18.sql, present in schema_dump_19.sql and live). FKs:
// quotation_id -> sales.quotations(id) ON DELETE CASCADE, purchase_order_id
// -> procurement.purchase_orders(id) ON DELETE SET NULL (nullable).
@Entity({ name: 'quotation_external_groups', schema: 'sales' })
export class QuotationExternalGroup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'quotation_id', type: 'uuid' })
  quotationId: string;

  @Column({
    name: 'source_type',
    type: 'enum',
    enum: ExternalSourceType,
    enumName: 'external_source_type',
    default: ExternalSourceType.IMPORT,
  })
  sourceType: ExternalSourceType;

  @Column({ name: 'source_name', type: 'text' })
  sourceName: string;

  // claude_prompt.txt ("CHANGE 1: Link the supplier of an external group
  // to procurement.suppliers by id"), item 1: nullable -- a group may
  // have no linked supplier at all (item 4: an existing, pre-this-round
  // group whose backfill found no match keeps this NULL indefinitely,
  // and that is a valid, permanent state, not a transitional one). FK is
  // declared in migration 1796206000000-QuotationExternalGroupSupplier
  // (ON DELETE SET NULL, matching the exact same reference pattern
  // inventory.lots/procurement.purchase_orders already use for this same
  // table) -- not declared here via TypeORM relation decorators, since
  // this module reads/writes this table entirely through raw SQL
  // (quotations.service.ts), not the repository/relations layer.
  @Column({ name: 'supplier_id', type: 'uuid', nullable: true })
  supplierId: string | null;

  @Column({ name: 'country', type: 'text', default: '' })
  country: string;

  @Column({ name: 'currency', type: 'char', length: 3, default: 'THB' })
  currency: string;

  @Column({ name: 'exchange_rate', type: 'numeric', precision: 18, scale: 8, default: 1 })
  exchangeRate: string;

  @Column({ name: 'actual_exchange_rate', type: 'numeric', precision: 18, scale: 8, nullable: true })
  actualExchangeRate: string | null;

  @Column({ name: 'shipping_cost', type: 'numeric', precision: 14, scale: 2, default: 0 })
  shippingCost: string;

  @Column({ name: 'import_tax', type: 'numeric', precision: 14, scale: 2, default: 0 })
  importTax: string;

  @Column({ name: 'estimated_delivery', type: 'text', default: '' })
  estimatedDelivery: string;

  @Column({ name: 'warranty', type: 'text', default: '' })
  warranty: string;

  @Column({ name: 'installation_included', type: 'boolean', default: false })
  installationIncluded: boolean;

  @Column({ name: 'contains_stock_items', type: 'boolean', default: false })
  containsStockItems: boolean;

  @Column({ name: 'purchase_order_id', type: 'uuid', nullable: true })
  purchaseOrderId: string | null;

  @Column({ name: 'po_number_snapshot', type: 'text', nullable: true })
  poNumberSnapshot: string | null;

  @Column({ name: 'shipment_ref', type: 'text', nullable: true })
  shipmentRef: string | null;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'exchange_rate_date', type: 'date', nullable: true })
  exchangeRateDate: string | null;

  @Column({ name: 'brand', type: 'text', nullable: true })
  brand: string | null;

  @Column({ name: 'location', type: 'text', nullable: true })
  location: string | null;
}
