import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to inventory.units -- the real unit-of-measure table on the current
// inventory schema (v62). Not to be confused with inventory.item_units,
// which is a per-serial-number tracking table for by_serial items, an
// unrelated concept despite the similar name.
@Entity({ name: 'units', schema: 'inventory' })
export class Unit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'name', type: 'text' })
  name: string;

  @Column({ name: 'abbreviation', type: 'text', nullable: true })
  abbreviation: string | null;

  @Column({ name: 'is_active', type: 'boolean' })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
