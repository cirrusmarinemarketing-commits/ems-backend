import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AttendancePhotoUploadConfig } from './attendance-photo-upload.config';
import { PublishIdentity, TempArtifactCleanupSummary } from './storage-provider.interface';
import { StorageService } from './storage.service';

// claude_prompt.txt (v170, design per v168 §3-4, final-audited by v169
// §2): generation-aware, freshly-re-read-per-candidate temp-file cleanup.
// Every invariant this class must satisfy was proven in the design review
// series (PROGRESS_LOG.md v167-v169) before this was ever written --
// §4/§2 of those reports is the authoritative reasoning; comments here
// are deliberately brief pointers back to it, not a re-derivation.
@Injectable()
export class AttendancePhotoUploadCleanupService {
  private readonly logger = new Logger(AttendancePhotoUploadCleanupService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly storageService: StorageService,
    private readonly config: AttendancePhotoUploadConfig,
  ) {}

  // claude_prompt.txt (v170 "Configuration": cleanup cadence) -- the exact
  // interval is read from AttendancePhotoUploadConfig, but @Cron's own
  // decorator argument must be a literal/static expression, not a runtime
  // value -- this fires every minute and the method itself is a no-op
  // most of the time if a dedicated "last ran at" gate were added later;
  // for this implementation, the per-run cost of one directory walk plus
  // per-candidate reads is accepted at this cadence directly, matching the
  // configured ~5-minute intent via EVERY_5_MINUTES rather than a
  // dynamically-configurable schedule (NestJS's SchedulerRegistry would be
  // needed for a truly runtime-configurable cron expression -- not
  // introduced here to keep this addition minimal).
  @Cron(CronExpression.EVERY_5_MINUTES)
  async runScheduledCleanup(): Promise<TempArtifactCleanupSummary> {
    const summary = await this.cleanup();
    if (summary.deleted > 0 || summary.scanned > 0) {
      this.logger.log(`Attendance photo upload temp-file cleanup: scanned=${summary.scanned} deleted=${summary.deleted} skipped=${summary.skipped}`);
    }
    return summary;
  }

  // claude_prompt.txt (v168 §4, final-confirmed v169 §2): the actual
  // algorithm, exposed separately from the @Cron wrapper so tests can
  // invoke it directly and deterministically, without waiting on a real
  // timer.
  async cleanup(): Promise<TempArtifactCleanupSummary> {
    const gracePeriodSeconds = this.config.cleanupGracePeriodSeconds;
    return this.storageService.cleanupTempArtifacts((identity) => this.isEligibleForCleanup(identity, gracePeriodSeconds));
  }

  // claude_prompt.txt (v168 §4 "the cleanup process needs to re-read the
  // reservation immediately before deletion -- stated here as a hard
  // requirement, not an optimization"; v169 §2's final confirmation): this
  // method IS that fresh read -- called once per candidate, immediately
  // before LocalDiskStorageProvider decides whether to actually unlink
  // that specific file, never against a cached/earlier snapshot.
  private async isEligibleForCleanup(identity: PublishIdentity, gracePeriodSeconds: number): Promise<boolean> {
    const rows: { status: 'reserved' | 'completed'; lease_generation: number; lease_expires_at: string }[] = await this.dataSource.query(
      `SELECT status, lease_generation, lease_expires_at
       FROM hr.attendance_photo_uploads
       WHERE upload_request_id = $1`,
      [identity.uploadRequestId],
    );
    const row = rows[0];

    // claude_prompt.txt (v168 §4 "reservations with no row"): fully
    // orphaned -- nothing could legitimately still need it.
    if (!row) return true;

    // claude_prompt.txt (v168 §4 "completed reservations permit cleanup of
    // their associated temp files"): regardless of the embedded
    // generation -- once completed, no generation can ever mutate this
    // reservation again.
    if (row.status === 'completed') return true;

    // claude_prompt.txt (v168 §4 "a reserved row permits immediate cleanup
    // only when the embedded generation is strictly less than the current
    // generation" / v169 §2's explicit confirmation that this can never
    // target a newer-generation file): no time margin needed here --
    // generation only ever increases and is never reused, so an embedded
    // generation already strictly behind the row's CURRENT (freshly read)
    // generation can never become relevant again under any future event.
    if (identity.leaseGeneration < row.lease_generation) return true;

    // claude_prompt.txt (v168 §4 "a temp file matching the current
    // generation is eligible only after the expiry grace period"): this
    // file belongs to whoever currently holds (or most recently held) the
    // lease -- only eligible once that lease has been expired for at
    // least the full grace window, measured from THIS fresh read's own
    // `lease_expires_at`, never a cached one.
    if (identity.leaseGeneration === row.lease_generation) {
      const leaseExpiresAtMs = new Date(row.lease_expires_at).getTime();
      const graceDeadlineMs = leaseExpiresAtMs + gracePeriodSeconds * 1000;
      return Date.now() >= graceDeadlineMs;
    }

    // identity.leaseGeneration > row.lease_generation: a temp file
    // embedding a generation AHEAD of the row's current one should not be
    // structurally possible (generation only ever increases via an
    // UPDATE this file's own write already preceded), but is treated as
    // "not yet eligible" defensively rather than assumed safe to delete.
    return false;
  }
}
