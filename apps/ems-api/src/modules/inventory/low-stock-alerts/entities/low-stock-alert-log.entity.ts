import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export enum LowStockAlertType {
  AUTOMATIC = 'automatic',
  MANUAL = 'manual',
}

export enum LowStockAlertDeliveryStatus {
  PENDING = 'pending',
  SENT = 'sent',
  FAILED = 'failed',
}

// Maps to inventory.low_stock_alert_logs
// (1796185000000-LowStockAlertsModule) -- an append-only record of every
// email delivery attempt. The table's own partial unique index
// (item_id, episode_id, recipient_email) WHERE alert_type = 'automatic'
// AND delivery_status = 'sent' is the database-level guarantee that a
// successful automatic delivery for a given item/episode/recipient is
// never duplicated; this entity does not re-enforce that in code.
@Entity({ name: 'low_stock_alert_logs', schema: 'inventory' })
export class LowStockAlertLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'item_id', type: 'uuid' })
  itemId: string;

  @Column({ name: 'episode_id', type: 'uuid' })
  episodeId: string;

  @Column({ name: 'recipient_email', type: 'text' })
  recipientEmail: string;

  @Column({ name: 'alert_type', type: 'text' })
  alertType: LowStockAlertType;

  @Column({ name: 'delivery_status', type: 'text' })
  deliveryStatus: LowStockAlertDeliveryStatus;

  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sentAt: Date | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
