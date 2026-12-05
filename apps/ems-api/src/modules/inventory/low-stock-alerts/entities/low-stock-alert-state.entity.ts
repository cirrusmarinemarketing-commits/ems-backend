import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

// Maps to inventory.low_stock_alert_states
// (1796185000000-LowStockAlertsModule) -- one row per item, tracking its
// current low-stock episode. A null episode_id means the item has never
// entered low stock; episode_id is otherwise a stable identifier shared
// with low_stock_alert_logs rows for the same episode, across both the
// open period and after recovery (recovered_at set, episode_id kept for
// historical log correlation).
@Entity({ name: 'low_stock_alert_states', schema: 'inventory' })
export class LowStockAlertState {
  @PrimaryColumn('uuid', { name: 'item_id' })
  itemId: string;

  @Column({ name: 'is_low_stock', type: 'boolean', default: false })
  isLowStock: boolean;

  @Column({ name: 'episode_id', type: 'uuid', nullable: true })
  episodeId: string | null;

  @Column({ name: 'episode_started_at', type: 'timestamptz', nullable: true })
  episodeStartedAt: Date | null;

  @Column({ name: 'recovered_at', type: 'timestamptz', nullable: true })
  recoveredAt: Date | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
