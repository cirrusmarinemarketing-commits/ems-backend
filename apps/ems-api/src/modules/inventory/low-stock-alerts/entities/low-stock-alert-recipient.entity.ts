import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to inventory.low_stock_alert_recipients
// (1796185000000-LowStockAlertsModule). Case-insensitive duplicate
// prevention is enforced by the table's own UNIQUE index on lower(email),
// not here.
@Entity({ name: 'low_stock_alert_recipients', schema: 'inventory' })
export class LowStockAlertRecipient {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'email', type: 'text' })
  email: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
