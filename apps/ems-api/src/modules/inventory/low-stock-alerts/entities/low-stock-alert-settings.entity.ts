import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

export enum LowStockAlertIntervalUnit {
  MINUTE = 'minute',
  HOUR = 'hour',
  DAY = 'day',
}

// Maps to inventory.low_stock_alert_settings
// (1796185000000-LowStockAlertsModule) -- a singleton by convention, seeded
// with exactly one row at this fixed id; see LOW_STOCK_ALERT_SETTINGS_ID.
@Entity({ name: 'low_stock_alert_settings', schema: 'inventory' })
export class LowStockAlertSettings {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'is_enabled', type: 'boolean', default: false })
  isEnabled: boolean;

  @Column({ name: 'interval_value', type: 'int', default: 1 })
  intervalValue: number;

  @Column({ name: 'interval_unit', type: 'text', default: LowStockAlertIntervalUnit.DAY })
  intervalUnit: LowStockAlertIntervalUnit;

  @Column({ name: 'timezone', type: 'text', default: 'Asia/Bangkok' })
  timezone: string;

  @Column({ name: 'last_run_at', type: 'timestamptz', nullable: true })
  lastRunAt: Date | null;

  @Column({ name: 'next_run_at', type: 'timestamptz', nullable: true })
  nextRunAt: Date | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy: string | null;
}

// Well-known fixed id for the one settings row this migration seeds --
// same established pattern as this codebase's own SYSTEM_ACTOR_ID
// constant (auto-close-sessions.task.ts): avoids a lookup query to find
// "the" settings row.
export const LOW_STOCK_ALERT_SETTINGS_ID = '00000000-0000-0000-0000-0000a2350001';
