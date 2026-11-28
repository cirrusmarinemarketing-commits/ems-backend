import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// [Companies -> core migration, claude_prompt.txt] New table, already
// applied. Plain uuid companyId column, no relation decorator -- matching
// this codebase's existing convention for every other companyId column
// (inventory.items, sales.quotations, core.departments).
@Entity({ name: 'company_bank_accounts', schema: 'core' })
export class CompanyBankAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'bank_name', type: 'text' })
  bankName: string;

  @Column({ type: 'text', nullable: true })
  branch: string | null;

  @Column({ name: 'bank_address', type: 'text', nullable: true })
  bankAddress: string | null;

  @Column({ name: 'account_name', type: 'text', nullable: true })
  accountName: string | null;

  @Column({ name: 'account_no', type: 'text', nullable: true })
  accountNo: string | null;

  @Column({ type: 'text', nullable: true })
  swift: string | null;

  @Column({ name: 'account_type', type: 'text', nullable: true })
  accountType: string | null;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
