import { ConflictException, ForbiddenException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash, randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { AttendancePhotoUploadConfig } from './attendance-photo-upload.config';
import { StorageCategory, StorageService } from './storage.service';

// claude_prompt.txt (v170 -- Backend Attendance Photo Upload Idempotency
// Implementation): the full, approved design from the v164-v169 review
// series (PROGRESS_LOG.md) implemented. This service is fundamentally a
// set of hand-crafted conditional SQL statements against one new table --
// the same shape and the same reasoning as AttendanceStorageAuthorization
// Service's own "raw SQL via @InjectDataSource(), no entity class" choice
// (see that service's own file/spec comments), reused here rather than
// forcing TypeORM's QueryBuilder to express `ON CONFLICT ... RETURNING`
// and the exact mutually-exclusive `<=`/`>` lease-boundary conditions
// (v169 §1) less directly.
//
// Kept entirely separate from the generic StorageService (never folded
// into it) -- mirrors how AttendanceStorageAuthorizationService already
// exists as its own attendance-specific layer on top of StorageService,
// per v165 §8's recommendation.

interface ReservationRow {
  id: string;
  user_id: string;
  upload_request_id: string;
  storage_key: string;
  content_sha256: string;
  mime_type: string;
  status: 'reserved' | 'completed';
  owner_token: string;
  lease_generation: number;
  lease_expires_at: string;
  reserved_at: string;
  completed_at: string | null;
}

export interface AttendancePhotoUploadRequest {
  userId: string;
  uploadRequestId: string;
  category: StorageCategory;
  file: { buffer: Buffer; originalname?: string; mimetype: string };
}

export interface AttendancePhotoUploadOutcome {
  storageKey: string;
}

function sha256Hex(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

@Injectable()
export class AttendancePhotoUploadReservationService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly storageService: StorageService,
    private readonly config: AttendancePhotoUploadConfig,
  ) {}

  // claude_prompt.txt (v169 §4 state machine, v170 implementation): the
  // single public entry point. Orchestrates reservation, lease
  // acquisition/renewal/takeover, the atomic publish, EEXIST recovery, and
  // generation-guarded completion as one re-entrant loop -- every branch
  // that could lose a race simply re-reads the current row and loops back
  // around, rather than the service being split into several methods that
  // would need to hand a "lost ownership, please retry" signal back and
  // forth between them.
  async uploadOrRecover(request: AttendancePhotoUploadRequest): Promise<AttendancePhotoUploadOutcome> {
    const contentSha256 = sha256Hex(request.file.buffer);
    const mimeType = request.file.mimetype;
    const myOwnerToken = randomUUID();
    const leaseDurationSeconds = this.config.leaseDurationSeconds;

    const candidateStorageKey = this.storageService.buildReservedStorageKey(
      request.category,
      request.userId,
      request.uploadRequestId,
      request.file,
    );

    let row = await this.insertReservation(
      request.userId,
      request.uploadRequestId,
      candidateStorageKey,
      contentSha256,
      mimeType,
      myOwnerToken,
      leaseDurationSeconds,
    );

    if (!row) {
      row = await this.mustReadReservation(request.userId, request.uploadRequestId);
      // claude_prompt.txt (v167 Critical Issue 2, v169 §6): rejected before
      // any lease is granted and strictly before any filesystem operation
      // -- a pure comparison of two already-in-hand values, never
      // requiring a file read to evaluate.
      if (row.content_sha256 !== contentSha256 || row.mime_type !== mimeType) {
        throw new ForbiddenException(
          'This uploadRequestId was already used with different photo content or a different image type. Generate a new uploadRequestId for different content.',
          { errorCode: 'ATTENDANCE_PHOTO_UPLOAD_IDENTITY_CONTENT_MISMATCH' },
        );
      }
    }

    const overallDeadline = Date.now() + this.config.eexistMaxWaitMs;

    // eslint-disable-next-line no-constant-condition
    while (true) {
      if (row.status === 'completed') {
        return { storageKey: row.storage_key };
      }

      const leaseExpiresAtMs = new Date(row.lease_expires_at).getTime();
      const leaseExpired = leaseExpiresAtMs <= Date.now();
      const isMine = row.owner_token === myOwnerToken;

      if (isMine && !leaseExpired) {
        const outcome = await this.finalizeOwned(row, request.file.buffer, contentSha256, mimeType, myOwnerToken, leaseDurationSeconds);
        if (outcome) return outcome;
        // claude_prompt.txt (v169 §4 / v170): completion lost the race
        // (lease superseded between publish and the completion UPDATE) --
        // re-read fresh and loop; whichever branch now applies (likely
        // "completed" if a later worker already finished) is evaluated
        // from scratch on the next iteration.
        row = await this.mustReadReservation(request.userId, request.uploadRequestId);
        continue;
      }

      if (leaseExpired) {
        const takenOver = await this.takeover(request.userId, request.uploadRequestId, myOwnerToken, leaseDurationSeconds);
        if (takenOver) {
          row = takenOver;
          continue;
        }
        // Someone else's takeover committed first -- re-read and
        // re-evaluate from scratch.
        row = await this.mustReadReservation(request.userId, request.uploadRequestId);
        continue;
      }

      // Owned by someone else, lease still unexpired, not yet completed --
      // bounded wait (v167 §2, v169 §4's "unexpired lease elsewhere" case).
      if (Date.now() >= overallDeadline) {
        // claude_prompt.txt (v169 §9 item 3): the exact client-facing
        // retry contract (status code chosen here, 409; whether to also
        // set a Retry-After HTTP header) was left as an explicit open
        // decision across the design review series and is not invented
        // here -- ConflictException + a distinct errorCode is the
        // minimum, already-established pattern this codebase uses
        // elsewhere (e.g. AppAttendanceService's own ConflictException
        // usage) for "retryable, caller should try again."
        throw new ConflictException(
          'Another upload attempt for this photo is already in progress. Please retry shortly.',
          { errorCode: 'ATTENDANCE_PHOTO_UPLOAD_LEASE_HELD' },
        );
      }
      await sleep(this.config.eexistPollIntervalMs);
      row = await this.mustReadReservation(request.userId, request.uploadRequestId);
    }
  }

  // claude_prompt.txt (v169 §4 steps 2-10, v170): called only once this
  // service holds a current, unexpired, matching-generation claim on the
  // row. Renews first if more than the configured fraction of the lease
  // has already elapsed (v169 §5's renewal policy), then publishes,
  // verifies, and attempts completion. Returns null (never throws) when
  // the race is lost at the very last step, signalling the caller's loop
  // to re-read and retry rather than treating that as a failure.
  private async finalizeOwned(
    row: ReservationRow,
    buffer: Buffer,
    contentSha256: string,
    mimeType: string,
    ownerToken: string,
    leaseDurationSeconds: number,
  ): Promise<AttendancePhotoUploadOutcome | null> {
    let current = row;

    const remainingMs = new Date(current.lease_expires_at).getTime() - Date.now();
    const thresholdMs = leaseDurationSeconds * 1000 * this.config.renewalThresholdFraction;
    if (remainingMs < thresholdMs) {
      const renewed = await this.renew(current.user_id, current.upload_request_id, ownerToken, current.lease_generation, leaseDurationSeconds);
      if (!renewed) {
        // claude_prompt.txt (v169 §5): renewal failure (confirmed zero-rows
        // OR this call throwing) must be treated as ownership possibly
        // lost -- abort this finalize attempt without proceeding to
        // publishIfAbsent, never risk publishing under a claim that may
        // already be stale.
        return null;
      }
      current = renewed;
    }

    let publishError: unknown;
    let publishResult: 'published' | 'conflict' | undefined;
    try {
      publishResult = await this.storageService.publishIfAbsent(current.storage_key, buffer, {
        uploadRequestId: current.upload_request_id,
        leaseGeneration: current.lease_generation,
      });
    } catch (err) {
      publishError = err;
    }

    if (publishError) {
      // claude_prompt.txt (v167 §5, v170 "fail closed"): any fs.link()
      // failure other than EEXIST (surfaced here as publishIfAbsent
      // throwing rather than resolving 'conflict') is a hard failure --
      // never retried silently under a fallback, never converted into a
      // 'conflict'-shaped recovery. The lease is left exactly as it is;
      // it will expire naturally for a later attempt.
      if (publishError instanceof Error && (publishError as NodeJS.ErrnoException).code) {
        const code = (publishError as NodeJS.ErrnoException).code;
        throw new InternalServerErrorException(
          `The attendance photo could not be published to storage (filesystem error: ${code}). This may indicate the configured storage location does not support the required atomic-publish operation.`,
          { errorCode: 'ATTENDANCE_PHOTO_STORAGE_UNAVAILABLE' },
        );
      }
      throw publishError;
    }

    // claude_prompt.txt (v166 §4, v167 Critical Issue 3): verify the
    // content actually at the final key -- re-read from the FINAL path,
    // never trust the pre-publish buffer blindly -- regardless of whether
    // THIS call published it or found it already there via EEXIST.
    const finalBuffer = await this.storageService.read(current.storage_key);
    const finalHash = finalBuffer ? sha256Hex(finalBuffer) : null;
    if (finalHash !== contentSha256) {
      // claude_prompt.txt (v167 Critical Issue 1 "existing final file
      // whose SHA-256 does not match"): never delete, never overwrite,
      // never mark completed -- surfaced as an internal error for
      // investigation, the file is left exactly as found.
      throw new InternalServerErrorException(
        'The published attendance photo failed integrity verification against its reserved content hash.',
        { errorCode: 'ATTENDANCE_PHOTO_INTEGRITY_VERIFICATION_FAILED' },
      );
    }

    // claude_prompt.txt (v167 Critical Issue 1 "current lease owner
    // encounters an existing final file"): this worker holds valid,
    // current ownership (checked by the caller before calling this
    // method) AND has now independently verified the file -- entitled to
    // mark completion, via the v169 §1/§2-corrected, generation- AND
    // lease-guarded completion UPDATE.
    const completed = await this.tryComplete(current.user_id, current.upload_request_id, ownerToken, current.lease_generation);
    if (!completed) return null;
    return { storageKey: completed.storage_key };
  }

  private async insertReservation(
    userId: string,
    uploadRequestId: string,
    storageKey: string,
    contentSha256: string,
    mimeType: string,
    ownerToken: string,
    leaseDurationSeconds: number,
  ): Promise<ReservationRow | null> {
    const rows: ReservationRow[] = await this.dataSource.query(
      `INSERT INTO hr.attendance_photo_uploads
         (user_id, upload_request_id, storage_key, content_sha256, mime_type, owner_token, lease_generation, lease_expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, 1, clock_timestamp() + ($7 * interval '1 second'))
       ON CONFLICT (user_id, upload_request_id) DO NOTHING
       RETURNING *`,
      [userId, uploadRequestId, storageKey, contentSha256, mimeType, ownerToken, leaseDurationSeconds],
    );
    return rows[0] ?? null;
  }

  private async readReservation(userId: string, uploadRequestId: string): Promise<ReservationRow | null> {
    const rows: ReservationRow[] = await this.dataSource.query(
      `SELECT * FROM hr.attendance_photo_uploads WHERE user_id = $1 AND upload_request_id = $2`,
      [userId, uploadRequestId],
    );
    return rows[0] ?? null;
  }

  private async mustReadReservation(userId: string, uploadRequestId: string): Promise<ReservationRow> {
    const row = await this.readReservation(userId, uploadRequestId);
    if (!row) {
      throw new InternalServerErrorException(
        'The attendance photo upload reservation could not be found during recovery.',
        { errorCode: 'INTERNAL_SERVER_ERROR' },
      );
    }
    return row;
  }

  // claude_prompt.txt (v169 §3, v170): takeover -- `<=` (v169 §1's
  // corrected, inclusive boundary; the exact complement of renewal/
  // completion's own `>` below, together covering every possible
  // timestamp relationship with no gap and no overlap).
  private async takeover(
    userId: string,
    uploadRequestId: string,
    newOwnerToken: string,
    leaseDurationSeconds: number,
  ): Promise<ReservationRow | null> {
    // claude_prompt.txt (v170): TypeORM's postgres driver returns an
    // `UPDATE ... RETURNING *` result as a TUPLE [rows[], affectedCount]
    // -- NOT the flat rows array `INSERT ... RETURNING *` returns.
    // Verified empirically this round (a throwaway script against this
    // project's own scratch-DB setup, not assumed from documentation).
    // Destructuring this correctly is load-bearing: `result[0]` on the
    // undestructured tuple is itself an array (`[]` on a non-match),
    // which is truthy, not null -- silently treating every UPDATE as
    // "succeeded" regardless of whether any row actually matched.
    const [rows]: [ReservationRow[], number] = await this.dataSource.query(
      `UPDATE hr.attendance_photo_uploads
       SET owner_token = $3,
           lease_generation = lease_generation + 1,
           lease_expires_at = clock_timestamp() + ($4 * interval '1 second')
       WHERE user_id = $1 AND upload_request_id = $2
         AND status = 'reserved'
         AND lease_expires_at <= clock_timestamp()
       RETURNING *`,
      [userId, uploadRequestId, newOwnerToken, leaseDurationSeconds],
    );
    return rows[0] ?? null;
  }

  // claude_prompt.txt (v168 §1, v169 §1-corrected): renewal requires an
  // UNEXPIRED lease (`>`) -- an expired worker must always abandon its
  // generation, even if no takeover has occurred yet (v168's own
  // correction of v167's unconditional-renewal bug).
  private async renew(
    userId: string,
    uploadRequestId: string,
    ownerToken: string,
    leaseGeneration: number,
    leaseDurationSeconds: number,
  ): Promise<ReservationRow | null> {
    // claude_prompt.txt (v170): same tuple-shape correction as `takeover`
    // above.
    const [rows]: [ReservationRow[], number] = await this.dataSource.query(
      `UPDATE hr.attendance_photo_uploads
       SET lease_expires_at = clock_timestamp() + ($5 * interval '1 second')
       WHERE user_id = $1 AND upload_request_id = $2
         AND owner_token = $3 AND lease_generation = $4
         AND status = 'reserved'
         AND lease_expires_at > clock_timestamp()
       RETURNING *`,
      [userId, uploadRequestId, ownerToken, leaseGeneration, leaseDurationSeconds],
    );
    return rows[0] ?? null;
  }

  // claude_prompt.txt (v168 §1, v169 §1-corrected): completion ALSO
  // requires an unexpired lease, symmetric with renewal -- a stale
  // generation must never complete (v166 Critical Scenario 3 / v167
  // Critical Issue 1's explicit requirement), and this is the exact
  // mechanism that enforces it: if this worker's lease expired (even with
  // nobody having taken over yet), this UPDATE affects zero rows.
  private async tryComplete(
    userId: string,
    uploadRequestId: string,
    ownerToken: string,
    leaseGeneration: number,
  ): Promise<ReservationRow | null> {
    // claude_prompt.txt (v170): same tuple-shape correction as `takeover`
    // above.
    const [rows]: [ReservationRow[], number] = await this.dataSource.query(
      `UPDATE hr.attendance_photo_uploads
       SET status = 'completed', completed_at = clock_timestamp()
       WHERE user_id = $1 AND upload_request_id = $2
         AND owner_token = $3 AND lease_generation = $4
         AND status = 'reserved'
         AND lease_expires_at > clock_timestamp()
       RETURNING *`,
      [userId, uploadRequestId, ownerToken, leaseGeneration],
    );
    return rows[0] ?? null;
  }
}
