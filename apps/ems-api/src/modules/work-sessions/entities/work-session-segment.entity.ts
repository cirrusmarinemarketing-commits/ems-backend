import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to hr.work_session_segments in database/schema_dump_46(with_data).sql
// (claude_prompt.txt -- technician two-layer check-in flow audit/fix).
// Already applied directly to the live v46 database -- no migration file
// in this repo creates this table or the hr.work_segment_type enum (see
// that round's report). segment_type is a native Postgres enum in the
// database; mapped as varchar here, same convention as every other native
// enum column in this codebase (synchronize is permanently false, so the
// database enforces the real constraint, not TypeORM).
// idx_segments_one_open_per_session (a partial unique index on
// work_session_id WHERE ended_at IS NULL) is the real authority for "at
// most one open segment per session" -- not enforced here, only relied on.
@Entity({ name: 'work_session_segments', schema: 'hr' })
export class WorkSessionSegment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'work_session_id', type: 'uuid' })
  workSessionId: string;

  // Must equal the parent hr.work_sessions row's own user_id -- enforced in
  // WorkSessionService (no DB constraint ties the two columns together).
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'segment_type', type: 'varchar' })
  segmentType: 'work' | 'break';

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  // GENERATED STORED in the DB (minutes between started_at/ended_at) --
  // never write to this column.
  @Column({ name: 'duration_minutes', type: 'numeric', precision: 8, scale: 2, nullable: true })
  durationMinutes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
