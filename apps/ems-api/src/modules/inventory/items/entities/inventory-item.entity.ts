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
// claude_prompt.txt ("Implementation Task -- Add container_only
// Inventory Return Policy"): CONTAINER_ONLY added per
// 1796190000000-ContainerOnlyReturnPolicyEnum.ts. The material stock
// unit/quantity path is unchanged for items using this policy -- only
// inventory.returns_on_status_change's own branching (see
// 1796191000000-ContainerOnlyReturnTrigger.ts) treats it differently
// from 'full'/'partial'/'none'.
export enum ReturnPolicy {
  FULL = 'full',
  PARTIAL = 'partial',
  NONE = 'none',
  CONTAINER_ONLY = 'container_only',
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

  // claude_prompt.txt ("v231 -- Inventory Item Activation and Reorder
  // Point Implementation"): both columns already existed physically on
  // inventory.items (confirmed against the real schema, nullable, same
  // defaults) but were never mapped here -- see
  // 1796183000000-InventoryItemActivationAndReorderPoint.ts for the full
  // discovery. reorderPoint follows the same numeric(12,3)-as-string
  // convention every other inventory quantity column in this codebase
  // uses (lot_lines.quantity, stock_reservations.quantity,
  // stock_adjustment_lines.quantity) -- never a JS number, to avoid
  // floating-point precision loss on a NUMERIC column.
  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'reorder_point', type: 'numeric', precision: 12, scale: 3, default: 5 })
  reorderPoint: string;
}
