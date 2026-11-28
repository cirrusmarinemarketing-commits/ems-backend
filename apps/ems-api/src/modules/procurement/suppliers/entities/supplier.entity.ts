import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to procurement.suppliers in database/schema.sql.
//
// [Merge step 1] `abbreviation` was missing entirely, and `status` was
// typed as plain `varchar` instead of the live `supplier_status` enum --
// confirmed live against inventory_sys's own Supplier entity (the correct,
// current one) and against information_schema.columns/pg_enum directly.
// `SupplierStatus` is now the canonical definition here (moved from
// create-supplier.dto.ts, which previously defined its own independent
// copy of the same two values) -- create/update DTOs import it from this
// file now.
export enum SupplierStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

@Entity({ name: 'suppliers', schema: 'procurement' })
export class Supplier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'name', type: 'text' })
  name: string;

  @Column({ name: 'contact_name', type: 'text', nullable: true })
  contactName: string | null;

  @Column({ name: 'email', type: 'text', nullable: true })
  email: string | null;

  @Column({ name: 'phone', type: 'text', nullable: true })
  phone: string | null;

  @Column({ name: 'website', type: 'text', nullable: true })
  website: string | null;

  @Column({ name: 'address', type: 'text', nullable: true })
  address: string | null;

  @Column({ name: 'city', type: 'text', nullable: true })
  city: string | null;

  @Column({ name: 'country', type: 'text', nullable: true })
  country: string | null;

  @Column({ name: 'category', type: 'text', nullable: true })
  category: string | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: SupplierStatus,
    enumName: 'supplier_status',
    default: SupplierStatus.ACTIVE,
  })
  status: SupplierStatus;

  @Column({ name: 'tax_id', type: 'text', nullable: true })
  taxId: string | null;

  @Column({ name: 'payment_terms', type: 'text', nullable: true })
  paymentTerms: string | null;

  @Column({ name: 'rating', type: 'numeric', precision: 2, scale: 1, nullable: true })
  rating: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  // Multi-company + computed barcode scheme (migration_multi_company_and_
  // barcode.sql): unique short code, nullable at the DB level. NOTE: despite
  // inventory_sys's own entity comment calling this "required going forward
  // for any supplier meant to be a valid 'preferred supplier'" for
  // inventory.items_set_barcode() -- that's stale documentation there, not
  // current behavior, confirmed live: the barcode trigger actually reads
  // inventory.brands.abbreviation (via items.brand_id), not
  // procurement.suppliers.abbreviation -- see inventory_sys's own
  // brand.entity.ts comment ("used to (incorrectly) read item_suppliers'
  // is_preferred link instead... before this migration"), which confirms
  // the barcode dependency moved off supplier abbreviation entirely.
  // Kept optional here for that reason -- see create-supplier.dto.ts for
  // the full reasoning.
  @Column({ name: 'abbreviation', type: 'text', nullable: true })
  abbreviation: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
