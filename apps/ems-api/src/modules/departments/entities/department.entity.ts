
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'departments', schema: 'core' })
export class Department {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // [Companies -> core migration, claude_prompt.txt] "core.departments.
  // company_id is NOT NULL" -- already true in the live DB; this entity
  // just didn't map the column until now. Plain uuid column, no relation
  // decorator, matching this codebase's existing convention for every
  // other companyId column (inventory.items, sales.quotations).
  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ type: 'text', unique: true })
  code: string;

  @Column({ type: 'text', unique: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamptz',
  })
  updatedAt: Date;
}
