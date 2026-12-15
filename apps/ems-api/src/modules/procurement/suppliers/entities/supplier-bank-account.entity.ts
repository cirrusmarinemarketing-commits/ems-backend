import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to procurement.supplier_bank_accounts (migration
// 1796199000000-SupplierBankAccountsAndBrands). ON DELETE CASCADE from
// procurement.suppliers is enforced at the DB level, not duplicated here --
// this entity has no relation decorator back to Supplier, matching this
// module's existing flat-entity style (supplier.entity.ts has none either).
@Entity({ name: 'supplier_bank_accounts', schema: 'procurement' })
export class SupplierBankAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'supplier_id', type: 'uuid' })
  supplierId: string;

  @Column({ name: 'bank_name', type: 'text', nullable: true })
  bankName: string | null;

  @Column({ name: 'bank_account_name', type: 'text' })
  bankAccountName: string;

  @Column({ name: 'bank_account_number', type: 'text' })
  bankAccountNumber: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
