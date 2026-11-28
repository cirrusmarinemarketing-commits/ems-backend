import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to hr.attendance_windows (new, see the module's migration). Company-
// wide, not per-employee -- a handful of rows, one per named window
// (morning_in / lunch_out / afternoon_in / leave in the seed), all editable
// via PATCH /attendance-windows. Not read by, and does not affect,
// hr.working_schedules or the clock check-in/check-out flow -- this is a
// separate concept for the fingerprint-device scan feed only.
@Entity({ name: 'attendance_windows', schema: 'hr' })
export class AttendanceWindow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'code', type: 'text' })
  code: string;

  @Column({ name: 'kind', type: 'varchar' })
  kind: 'in' | 'lunch' | 'out';

  // `time` columns come back from pg as 'HH:mm:ss' strings; see
  // device-scan-rules.ts#timeStringToMinutes for how they're interpreted.
  @Column({ name: 'from_time', type: 'time' })
  fromTime: string;

  @Column({ name: 'until_time', type: 'time' })
  untilTime: string;

  @Column({ name: 'reference_time', type: 'time', nullable: true })
  referenceTime: string | null;

  @Column({ name: 'grace_minutes', type: 'integer', nullable: true, default: 0 })
  graceMinutes: number | null;

  @Column({ name: 'sort_order', type: 'integer' })
  sortOrder: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
