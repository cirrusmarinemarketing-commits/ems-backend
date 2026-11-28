import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'device_scans', schema: 'hr' })
@Index(['deviceId', 'deviceUserCode', 'scannedAt'], { unique: true })
export class DeviceScan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'device_id', type: 'text' })
  deviceId: string;

  @Column({ name: 'machine_no', type: 'integer' })
  machineNo: number;

  @Column({ name: 'device_user_code', type: 'bigint' })
  deviceUserCode: string;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  teamMemberId: string | null;

  @Column({ name: 'scanned_at', type: 'timestamptz' })
  scannedAt: Date;

  @Column({ name: 'received_at', type: 'timestamptz' })
  receivedAt: Date;

  @Column({ name: 'work_date', type: 'date' })
  workDate: string;

  @Column({ name: 'window_code', type: 'text', nullable: true })
  windowCode: string | null;

  @Column({ name: 'counted', type: 'boolean' })
  counted: boolean;

  @Column({ name: 'not_counted_reason', type: 'text', nullable: true })
  notCountedReason:
  | 'duplicate_in_window'
  | 'outside_window'
  | 'unmatched_employee_code'
  | 'inactive_employee'
  | null;

  @Column({ name: 'flag', type: 'text', nullable: true })
  flag: 'first_scan_not_in_entry_window' | null;

  @Column({ name: 'late_minutes', type: 'integer', nullable: true })
  lateMinutes: number | null;

  @Column({ name: 'early_leave_minutes', type: 'integer', nullable: true })
  earlyLeaveMinutes: number | null;

  // claude_prompt.txt (v143 -- Backend API Integration: Work Date Filtering
  // & Overtime Exposure): maps the `over_time` column added by the v142
  // migration (1788528000000-DeviceScansLeaveOvertime.ts) -- nullable,
  // no application-side default, no application-side calculation. The
  // database trigger introduced in v142 is the only writer of this
  // column; this entity only reads/exposes it. NOT yet applied to the
  // live database as of this round (see PROGRESS_LOG.md's own v142/v143
  // entries) -- a runtime SELECT against this column will fail until that
  // migration is run there.
  @Column({ name: 'over_time', type: 'integer', nullable: true })
  overTime: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  // claude_prompt.txt (v84 -- App Attendance Backend Implementation):
  // the DB column already defaults to 'fingerprint' NOT NULL (confirmed in
  // database/schema_dump_32.sql) -- not previously mapped on this entity.
  @Column({ name: 'source', type: 'varchar', length: 20 })
  source: 'fingerprint' | 'app';

  // Nullable: only App-sourced rows carry a value (see the manual SQL
  // deliverable's partial unique index, scoped to source = 'app'); every
  // existing Fingerprint row has no client_request_id and none is expected.
  @Column({ name: 'client_request_id', type: 'uuid', nullable: true })
  clientRequestId: string | null;

  @Column({ name: 'latitude', type: 'double precision', nullable: true })
  latitude: number | null;

  @Column({ name: 'longitude', type: 'double precision', nullable: true })
  longitude: number | null;

  @Column({ name: 'accuracy', type: 'double precision', nullable: true })
  accuracy: number | null;

  // claude_prompt.txt (v151 -- Storage Authorization + Attendance Photo
  // Integration): maps the `photo_storage_key` column added by the v151
  // migration (1788529000000-DeviceScansPhotoStorageKey.ts) -- nullable, no
  // application-side default. A relative StorageService key (never an
  // absolute filesystem path), scoped to StorageCategory.ATTENDANCE. Stays
  // NULL for fingerprint-sourced rows and for resolvePendingCheckout()'s
  // own synthetic rows (neither ever has a photo) and, until the photo
  // enforcement configuration key is enabled (see AppAttendanceService),
  // for a normal app-sourced submission with no selfieStorageKey either.
  // NOT yet applied to the live database as of this round -- that
  // migration was created but deliberately not executed (claude_prompt.txt
  // v151: "Database migration execution is NOT authorized").
  @Column({ name: 'photo_storage_key', type: 'text', nullable: true })
  photoStorageKey: string | null;
}
