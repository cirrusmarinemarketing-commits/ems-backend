import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// claude_prompt.txt (v170 -- Backend Attendance Photo Upload Idempotency
// Implementation, "Configuration" section): every numeric value here was
// left as an explicit open decision across v164-v169 (PROGRESS_LOG.md) --
// none of them existed anywhere in this codebase before, and no comparable
// backend-side timeout/lease convention was found to inherit from. The
// defaults below are chosen with the following reasoning, not invented
// arbitrarily:
//
// - LEASE_SECONDS (60): the existing reference points are Flutter-side --
//   AttendanceService.uploadTimeout (30s) and AuthService.authRequestTimeout
//   (10s), both client-side request timeouts, not comparable to a
//   server-side lease duration. A lease must outlast a complete write(<=5MB)
//   + hash + fs.link + re-verify + complete cycle even under adverse
//   conditions (slow disk, event-loop contention from other concurrent
//   requests on this same single-threaded Node process -- v167 §5's own
//   reasoning for why renewal is necessary at all). 60s is generously many
//   multiples of the sub-second expected case while still keeping a
//   genuinely crashed worker's identity retryable within roughly the same
//   order of magnitude as the Flutter client's own patience window.
// - RENEWAL_THRESHOLD_FRACTION (0.5): renew once more than half the lease
//   has elapsed, rather than on a fixed periodic timer -- a one-shot check
//   immediately before the (potentially slow) filesystem work begins, per
//   v169's design, not a background interval.
// - MAX_PROCESSING_SECONDS (15): a conservative upper bound for a single
//   write+hash+link+verify cycle of a <=5MB file even under meaningfully
//   degraded conditions -- well under LEASE_SECONDS, leaving comfortable
//   headroom before the renewal threshold is even reached in the common
//   case.
// - CLEANUP_SAFETY_MARGIN_SECONDS (45): v168 §4's formula is
//   LEASE_DURATION + MAX_UPLOAD_PROCESSING_TIME + SAFETY_MARGIN; the margin
//   itself is deliberately generous (cleanup mistakes are categorically
//   worse than a slightly-delayed cleanup) -- 60+15+45 = 120s total grace
//   for a same-generation temp file, matching roughly the same order of
//   magnitude as LEASE_SECONDS itself rather than an arbitrarily larger or
//   smaller multiple.
// - CLEANUP_CADENCE_MINUTES (5): frequent enough to keep temp-file
//   accumulation bounded without adding meaningful load from a full
//   directory walk + per-candidate database read.
// - EEXIST_POLL_INTERVAL_MS (300) / EEXIST_MAX_WAIT_MS (3000): short enough
//   that the common case (another worker is genuinely about to finish)
//   resolves well within the request's own round trip, bounded enough that
//   an HTTP request is never held open indefinitely.
//
// None of these are hardcoded as literals in the services that use them --
// every one is read through ConfigService with an explicit, validated
// default, so a deployment can override any of them via its own
// environment configuration without a code change.
@Injectable()
export class AttendancePhotoUploadConfig {
  constructor(private readonly configService: ConfigService) {}

  private numberOrDefault(key: string, fallback: number): number {
    const raw = this.configService.get<string>(key);
    if (raw === undefined || raw === null || raw === '') return fallback;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw new Error(`Invalid configuration value for ${key}: must be a positive number, got "${raw}".`);
    }
    return parsed;
  }

  get leaseDurationSeconds(): number {
    return this.numberOrDefault('ATTENDANCE_PHOTO_UPLOAD_LEASE_SECONDS', 60);
  }

  get renewalThresholdFraction(): number {
    const value = this.numberOrDefault('ATTENDANCE_PHOTO_UPLOAD_RENEWAL_THRESHOLD_FRACTION', 0.5);
    if (value <= 0 || value >= 1) {
      throw new Error(`ATTENDANCE_PHOTO_UPLOAD_RENEWAL_THRESHOLD_FRACTION must be between 0 and 1 (exclusive), got ${value}.`);
    }
    return value;
  }

  get maxProcessingSeconds(): number {
    return this.numberOrDefault('ATTENDANCE_PHOTO_UPLOAD_MAX_PROCESSING_SECONDS', 15);
  }

  get cleanupSafetyMarginSeconds(): number {
    return this.numberOrDefault('ATTENDANCE_PHOTO_UPLOAD_CLEANUP_SAFETY_MARGIN_SECONDS', 45);
  }

  get cleanupCadenceMinutes(): number {
    return this.numberOrDefault('ATTENDANCE_PHOTO_UPLOAD_CLEANUP_CADENCE_MINUTES', 5);
  }

  get eexistPollIntervalMs(): number {
    return this.numberOrDefault('ATTENDANCE_PHOTO_UPLOAD_EEXIST_POLL_INTERVAL_MS', 300);
  }

  get eexistMaxWaitMs(): number {
    return this.numberOrDefault('ATTENDANCE_PHOTO_UPLOAD_EEXIST_MAX_WAIT_MS', 3000);
  }

  // claude_prompt.txt (v168 §4): LEASE_DURATION + MAX_UPLOAD_PROCESSING_TIME
  // + SAFETY_MARGIN, the exact grace period a same-generation temp file
  // must survive past its reservation's lease expiration before cleanup may
  // delete it.
  get cleanupGracePeriodSeconds(): number {
    return this.leaseDurationSeconds + this.maxProcessingSeconds + this.cleanupSafetyMarginSeconds;
  }
}
