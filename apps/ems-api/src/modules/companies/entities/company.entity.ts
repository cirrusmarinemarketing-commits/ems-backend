import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// [Companies -> core migration, claude_prompt.txt] Replaces the old
// inventory.companies-mapped Company entity (modules/inventory/companies,
// removed by this same change) -- the database migration that moves
// company data to core.companies is already applied; this entity maps
// the real, final column set as the task describes it. Read-only from the
// application's side: no create/update/delete endpoint exists for this
// table any more (see companies.controller.ts) -- company records are
// managed outside this app now.
@Entity({ name: 'companies', schema: 'core' })
export class Company {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  code: string;

  @Column({ name: 'barcode_letter', type: 'text', nullable: true })
  barcodeLetter: string | null;

  @Column({ type: 'text' })
  name: string;

  @Column({ name: 'tax_id', type: 'text', nullable: true })
  taxId: string | null;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  @Column({ name: 'head_office', type: 'text', nullable: true })
  headOffice: string | null;

  @Column({ type: 'text', nullable: true })
  tel: string | null;

  @Column({ type: 'text', nullable: true })
  email: string | null;

  @Column({ type: 'text', nullable: true })
  website: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'logo_url', type: 'text', nullable: true })
  logoUrl: string | null;

  @Column({ name: 'image_url', type: 'text', nullable: true })
  imageUrl: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
