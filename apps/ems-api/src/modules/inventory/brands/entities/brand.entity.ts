import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to inventory.brands. [Merge step 6] Extended from the read-only
// v115 port (id/name/abbreviation only) to the full column set this
// module's own CRUD needs -- createdAt/updatedAt/createdBy. description/
// image_url/url exist on the live table but are unused by inventory_sys's
// own CreateBrandDto/entity too (confirmed live) -- skipped here for the
// same reason, matching "same shapes as the original."
@Entity({ schema: 'inventory', name: 'brands' })
export class Brand {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  name: string;

  // Unique at the DB level (uq_brands_abbreviation), required -- an item's
  // barcode can never compute without this.
  @Column({ type: 'text' })
  abbreviation: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;
}
