import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to procurement.supplier_brands (migration
// 1796199000000-SupplierBankAccountsAndBrands) -- the supplier<->
// inventory.brands many-to-many link table. UNIQUE(supplier_id, brand_id)
// and both ON DELETE CASCADE FKs are enforced at the DB level; no
// updated_at column exists on this table (a pure link row is never
// edited in place, only inserted or deleted).
@Entity({ name: 'supplier_brands', schema: 'procurement' })
export class SupplierBrand {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'supplier_id', type: 'uuid' })
  supplierId: string;

  @Column({ name: 'brand_id', type: 'uuid' })
  brandId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
