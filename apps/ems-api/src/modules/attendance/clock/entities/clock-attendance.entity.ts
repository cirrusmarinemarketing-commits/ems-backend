import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to hr.clock_attendance in database/schema.sql (§33) -- the
// IMMUTABLE, append-only check-in/check-out event log (the real Attendance
// architecture's source of truth; see the large comment above this table in
// schema.sql for how it relates to hr.attendance_records and
// hr.work_sessions). Never updated/deleted at the DB level
// (trg_clock_attendance_append_only), so this module only ever creates/reads.
@Entity({ name: 'clock_attendance', schema: 'hr' })
export class ClockAttendance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  // [One user column per person link, pass 2 -- PROGRESS_LOG.md v31]
  // employee_name was dropped from hr.clock_attendance -- core.users.name is
  // the only copy now. Not a @Column: never persisted, only ever filled in
  // by ClockAttendanceService after a find/save, via attachUserNames(), so
  // the JSON response shape (and value, since user_id is NOT NULL here) is
  // unchanged.
  employeeName: string;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as employeeName above.
  employeeNickname: string | null;

  @Column({ name: 'clock_type', type: 'varchar' })
  clockType: string;

  @Column({ name: 'timestamp', type: 'timestamptz' })
  timestamp: Date;

  @Column({ name: 'working_schedule_id', type: 'uuid', nullable: true })
  workingScheduleId: string | null;

  // Computed once at insert time (ClockAttendanceService), never revised --
  // this row is immutable. late_minutes only applies to clock_in events;
  // early_departure_minutes/overtime_minutes only apply to clock_out events.
  @Column({ name: 'late_minutes', type: 'numeric', precision: 6, scale: 2, nullable: true })
  lateMinutes: string | null;

  @Column({ name: 'early_departure_minutes', type: 'numeric', precision: 6, scale: 2, nullable: true })
  earlyDepartureMinutes: string | null;

  @Column({ name: 'overtime_minutes', type: 'numeric', precision: 6, scale: 2, nullable: true })
  overtimeMinutes: string | null;

  // [Forgot-to-clock-out handling] NULL on clock_in rows; 'manual' or
  // 'auto_adjusted' on clock_out rows -- lets HR distinguish a real
  // manual checkout from one the system closed automatically at the
  // employee's configured standard end time because they never actually
  // pressed Clock-out.
  @Column({ name: 'checkout_type', type: 'varchar', nullable: true })
  checkoutType: string | null;

  @Column({ name: 'selfie_storage_key', type: 'text', nullable: true })
  selfieStorageKey: string | null;

  @Column({ name: 'latitude', type: 'numeric', precision: 9, scale: 6, nullable: true })
  latitude: string | null;

  @Column({ name: 'longitude', type: 'numeric', precision: 9, scale: 6, nullable: true })
  longitude: string | null;

  @Column({ name: 'accuracy', type: 'numeric', precision: 8, scale: 2, nullable: true })
  accuracy: string | null;

  @Column({ name: 'biometric_verified', type: 'boolean' })
  biometricVerified: boolean;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  // [One user column per person link] employee_id was dropped (it was
  // always equal to user_id in practice -- ClockAttendanceController's
  // resolveSelf() only ever lets a caller clock themselves in/out, so
  // employeeId/userId/createdBy were always the same id on every real
  // write; see PROGRESS_LOG.md v30). Kept as a computed alias of userId
  // so the JSON response shape (and any existing caller reading
  // .employeeId off an already-loaded row) is unchanged.
  get employeeId(): string {
    return this.userId;
  }

  toJSON() {
    return {
      id: this.id,
      employeeId: this.employeeId,
      userId: this.userId,
      employeeName: this.employeeName,
      employeeNickname: this.employeeNickname,
      clockType: this.clockType,
      timestamp: this.timestamp,
      workingScheduleId: this.workingScheduleId,
      lateMinutes: this.lateMinutes,
      earlyDepartureMinutes: this.earlyDepartureMinutes,
      overtimeMinutes: this.overtimeMinutes,
      checkoutType: this.checkoutType,
      selfieStorageKey: this.selfieStorageKey,
      latitude: this.latitude,
      longitude: this.longitude,
      accuracy: this.accuracy,
      biometricVerified: this.biometricVerified,
      notes: this.notes,
      createdAt: this.createdAt,
      createdBy: this.createdBy,
    };
  }
}
