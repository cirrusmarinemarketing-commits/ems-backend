import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to assets.tools in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'tools', schema: 'assets' })
export class Tool {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'name', type: 'text' })
  name: string;

  @Column({ name: 'code', type: 'text' })
  code: string;

  @Column({ name: 'category', type: 'text' })
  category: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'brand', type: 'text', nullable: true })
  brand: string | null;

  @Column({ name: 'model', type: 'text', nullable: true })
  model: string | null;

  @Column({ name: 'serial_number', type: 'text', nullable: true })
  serialNumber: string | null;

  @Column({ name: 'location', type: 'text', nullable: true })
  location: string | null;

  @Column({ name: 'purchase_date', type: 'date', nullable: true })
  purchaseDate: string | null;

  @Column({ name: 'purchase_price', type: 'numeric', precision: 14, scale: 2, nullable: true })
  purchasePrice: string | null;

  @Column({ name: 'current_value', type: 'numeric', precision: 14, scale: 2, nullable: true })
  currentValue: string | null;

  @Column({ name: 'condition', type: 'varchar' })
  condition: string;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'image_url', type: 'text', nullable: true })
  imageUrl: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
