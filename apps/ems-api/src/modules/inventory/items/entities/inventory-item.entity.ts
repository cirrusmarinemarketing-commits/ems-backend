import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 3: maps to the Round 1 "part" master shape of
// inventory.items (1788535000000-InventoryRedesignPartMaster). The
// previous version of this entity (part_name/part_no/item_type/barcode/
// unit_cost/tax_rate/reorder_point/is_active/notes/tracking_type/
// equivalent_group_id) matched the pre-redesign schema, now dropped.
//
// unit_id (uuid, NOT NULL, FK -> inventory.units) is restored per Round 2
// Step 0 -- Unit is still an open decision, not a decision to remove the
// column; kept here exactly as it already was before Round 1.
export enum ReturnPolicy {
  FULL = 'full',
  PARTIAL = 'partial',
  NONE = 'none',
}

@Entity({ name: 'items', schema: 'inventory' })
export class InventoryItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'part_code', type: 'text' })
  partCode: string;

  // Computed server-side by inventory.items_set_stock_code() -- never set
  // directly by the application.
  @Column({ name: 'stock_code', type: 'text' })
  stockCode: string;

  @Column({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2 })
  unitPrice: string;

  @Column({
    name: 'return_policy',
    type: 'enum',
    enum: ReturnPolicy,
    enumName: 'return_policy',
  })
  returnPolicy: ReturnPolicy;

  @Column({ name: 'image_path', type: 'text', nullable: true })
  imagePath: string | null;

  @Column({ name: 'brand_id', type: 'uuid' })
  brandId: string;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'unit_id', type: 'uuid' })
  unitId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy: string | null;
}
