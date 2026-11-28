import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm';

// Maps to inventory.item_categories. [Merge step 6] Extended from the
// read-only v62 port (id/name/parentId/description/createdAt only) to add
// `code` (unique at the DB level, uq_item_categories_code -- feeds
// inventory.items_set_barcode()) and the real parent/children
// self-relations -- inventory_sys/frontend's own Categories.tsx reads
// `category.parent.name` directly (confirmed live), so findAll()/findOne()
// must actually return it, not just the flat parentId.
//
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 3: `description` column removed (dropped in Round 1 --
// the long description text now lives in `name`, e.g. "Electrical &
// Electronic Systems"; confirmed still stored, just under this column,
// per Round 2 Step 0's explicit check). `abbreviation` added (new in
// Round 1, e.g. "Elec"). `code` is now NOT NULL with its own UNIQUE
// constraint (tightened in Round 1); `parent_id` stays exactly as before
// (restored, Round 2 Step 0).
@Entity({ name: 'item_categories', schema: 'inventory' })
export class ItemCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'name', type: 'text' })
  name: string;

  @Column({ name: 'parent_id', type: 'uuid', nullable: true })
  parentId: string | null;

  @Column({ name: 'abbreviation', type: 'text' })
  abbreviation: string;

  @Column({ type: 'text' })
  code: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => ItemCategory, (category) => category.children, { nullable: true })
  @JoinColumn({ name: 'parent_id' })
  parent: ItemCategory | null;

  @OneToMany(() => ItemCategory, (category) => category.parent)
  children: ItemCategory[];
}
