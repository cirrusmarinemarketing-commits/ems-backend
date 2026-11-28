"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AttendancePhotoUploadReservationService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const crypto_1 = require("crypto");
const typeorm_2 = require("typeorm");
const attendance_photo_upload_config_1 = require("./attendance-photo-upload.config");
const storage_service_1 = require("./storage.service");
function sha256Hex(buffer) {
    return (0, crypto_1.createHash)('sha256').update(buffer).digest('hex');
}
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
let AttendancePhotoUploadReservationService = class AttendancePhotoUploadReservationService {
    constructor(dataSource, storageService, config) {
        this.dataSource = dataSource;
        this.storageService = storageService;
        this.config = config;
    }
    // claude_prompt.txt (v169 §4 state machine, v170 implementation): the
    // single public entry point. Orchestrates reservation, lease
    // acquisition/renewal/takeover, the atomic publish, EEXIST recovery, and
    // generation-guarded completion as one re-entrant loop -- every branch
    // that could lose a race simply re-reads the current row and loops back
    // around, rather than the service being split into several methods that
    // would need to hand a "lost ownership, please retry" signal back and
    // forth between them.
    async uploadOrRecover(request) {
        const contentSha256 = sha256Hex(request.file.buffer);
        const mimeType = request.file.mimetype;
        const myOwnerToken = (0, crypto_1.randomUUID)();
        const leaseDurationSeconds = this.config.leaseDurationSeconds;
        const candidateStorageKey = this.storageService.buildReservedStorageKey(request.category, request.userId, request.uploadRequestId, request.file);
        let row = await this.insertReservation(request.userId, request.uploadRequestId, candidateStorageKey, contentSha256, mimeType, myOwnerToken, leaseDurationSeconds);
        if (!row) {
            row = await this.mustReadReservation(request.userId, request.uploadRequestId);
            // claude_prompt.txt (v167 Critical Issue 2, v169 §6): rejected before
            // any lease is granted and strictly before any filesystem operation
            // -- a pure comparison of two already-in-hand values, never
            // requiring a file read to evaluate.
            if (row.content_sha256 !== contentSha256 || row.mime_type !== mimeType) {
                throw new common_1.ForbiddenException('This uploadRequestId was already used with different photo content or a different image type. Generate a new uploadRequestId for different content.', { errorCode: 'ATTENDANCE_PHOTO_UPLOAD_IDENTITY_CONTENT_MISMATCH' });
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
                if (outcome)
                    return outcome;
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
                throw new common_1.ConflictException('Another upload attempt for this photo is already in progress. Please retry shortly.', { errorCode: 'ATTENDANCE_PHOTO_UPLOAD_LEASE_HELD' });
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
    async finalizeOwned(row, buffer, contentSha256, mimeType, ownerToken, leaseDurationSeconds) {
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
        let publishError;
        let publishResult;
        try {
            publishResult = await this.storageService.publishIfAbsent(current.storage_key, buffer, {
                uploadRequestId: current.upload_request_id,
                leaseGeneration: current.lease_generation,
            });
        }
        catch (err) {
            publishError = err;
        }
        if (publishError) {
            // claude_prompt.txt (v167 §5, v170 "fail closed"): any fs.link()
            // failure other than EEXIST (surfaced here as publishIfAbsent
            // throwing rather than resolving 'conflict') is a hard failure --
            // never retried silently under a fallback, never converted into a
            // 'conflict'-shaped recovery. The lease is left exactly as it is;
            // it will expire naturally for a later attempt.
            if (publishError instanceof Error && publishError.code) {
                const code = publishError.code;
                throw new common_1.InternalServerErrorException(`The attendance photo could not be published to storage (filesystem error: ${code}). This may indicate the configured storage location does not support the required atomic-publish operation.`, { errorCode: 'ATTENDANCE_PHOTO_STORAGE_UNAVAILABLE' });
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
            throw new common_1.InternalServerErrorException('The published attendance photo failed integrity verification against its reserved content hash.', { errorCode: 'ATTENDANCE_PHOTO_INTEGRITY_VERIFICATION_FAILED' });
        }
        // claude_prompt.txt (v167 Critical Issue 1 "current lease owner
        // encounters an existing final file"): this worker holds valid,
        // current ownership (checked by the caller before calling this
        // method) AND has now independently verified the file -- entitled to
        // mark completion, via the v169 §1/§2-corrected, generation- AND
        // lease-guarded completion UPDATE.
        const completed = await this.tryComplete(current.user_id, current.upload_request_id, ownerToken, current.lease_generation);
        if (!completed)
            return null;
        return { storageKey: completed.storage_key };
    }
    async insertReservation(userId, uploadRequestId, storageKey, contentSha256, mimeType, ownerToken, leaseDurationSeconds) {
        const rows = await this.dataSource.query(`INSERT INTO hr.attendance_photo_uploads
         (user_id, upload_request_id, storage_key, content_sha256, mime_type, owner_token, lease_generation, lease_expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, 1, clock_timestamp() + ($7 * interval '1 second'))
       ON CONFLICT (user_id, upload_request_id) DO NOTHING
       RETURNING *`, [userId, uploadRequestId, storageKey, contentSha256, mimeType, ownerToken, leaseDurationSeconds]);
        return rows[0] ?? null;
    }
    async readReservation(userId, uploadRequestId) {
        const rows = await this.dataSource.query(`SELECT * FROM hr.attendance_photo_uploads WHERE user_id = $1 AND upload_request_id = $2`, [userId, uploadRequestId]);
        return rows[0] ?? null;
    }
    async mustReadReservation(userId, uploadRequestId) {
        const row = await this.readReservation(userId, uploadRequestId);
        if (!row) {
            throw new common_1.InternalServerErrorException('The attendance photo upload reservation could not be found during recovery.', { errorCode: 'INTERNAL_SERVER_ERROR' });
        }
        return row;
    }
    // claude_prompt.txt (v169 §3, v170): takeover -- `<=` (v169 §1's
    // corrected, inclusive boundary; the exact complement of renewal/
    // completion's own `>` below, together covering every possible
    // timestamp relationship with no gap and no overlap).
    async takeover(userId, uploadRequestId, newOwnerToken, leaseDurationSeconds) {
        // claude_prompt.txt (v170): TypeORM's postgres driver returns an
        // `UPDATE ... RETURNING *` result as a TUPLE [rows[], affectedCount]
        // -- NOT the flat rows array `INSERT ... RETURNING *` returns.
        // Verified empirically this round (a throwaway script against this
        // project's own scratch-DB setup, not assumed from documentation).
        // Destructuring this correctly is load-bearing: `result[0]` on the
        // undestructured tuple is itself an array (`[]` on a non-match),
        // which is truthy, not null -- silently treating every UPDATE as
        // "succeeded" regardless of whether any row actually matched.
        const [rows] = await this.dataSource.query(`UPDATE hr.attendance_photo_uploads
       SET owner_token = $3,
           lease_generation = lease_generation + 1,
           lease_expires_at = clock_timestamp() + ($4 * interval '1 second')
       WHERE user_id = $1 AND upload_request_id = $2
         AND status = 'reserved'
         AND lease_expires_at <= clock_timestamp()
       RETURNING *`, [userId, uploadRequestId, newOwnerToken, leaseDurationSeconds]);
        return rows[0] ?? null;
    }
    // claude_prompt.txt (v168 §1, v169 §1-corrected): renewal requires an
    // UNEXPIRED lease (`>`) -- an expired worker must always abandon its
    // generation, even if no takeover has occurred yet (v168's own
    // correction of v167's unconditional-renewal bug).
    async renew(userId, uploadRequestId, ownerToken, leaseGeneration, leaseDurationSeconds) {
        // claude_prompt.txt (v170): same tuple-shape correction as `takeover`
        // above.
        const [rows] = await this.dataSource.query(`UPDATE hr.attendance_photo_uploads
       SET lease_expires_at = clock_timestamp() + ($5 * interval '1 second')
       WHERE user_id = $1 AND upload_request_id = $2
         AND owner_token = $3 AND lease_generation = $4
         AND status = 'reserved'
         AND lease_expires_at > clock_timestamp()
       RETURNING *`, [userId, uploadRequestId, ownerToken, leaseGeneration, leaseDurationSeconds]);
        return rows[0] ?? null;
    }
    // claude_prompt.txt (v168 §1, v169 §1-corrected): completion ALSO
    // requires an unexpired lease, symmetric with renewal -- a stale
    // generation must never complete (v166 Critical Scenario 3 / v167
    // Critical Issue 1's explicit requirement), and this is the exact
    // mechanism that enforces it: if this worker's lease expired (even with
    // nobody having taken over yet), this UPDATE affects zero rows.
    async tryComplete(userId, uploadRequestId, ownerToken, leaseGeneration) {
        // claude_prompt.txt (v170): same tuple-shape correction as `takeover`
        // above.
        const [rows] = await this.dataSource.query(`UPDATE hr.attendance_photo_uploads
       SET status = 'completed', completed_at = clock_timestamp()
       WHERE user_id = $1 AND upload_request_id = $2
         AND owner_token = $3 AND lease_generation = $4
         AND status = 'reserved'
         AND lease_expires_at > clock_timestamp()
       RETURNING *`, [userId, uploadRequestId, ownerToken, leaseGeneration]);
        return rows[0] ?? null;
    }
};
exports.AttendancePhotoUploadReservationService = AttendancePhotoUploadReservationService;
exports.AttendancePhotoUploadReservationService = AttendancePhotoUploadReservationService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource,
        storage_service_1.StorageService,
        attendance_photo_upload_config_1.AttendancePhotoUploadConfig])
], AttendancePhotoUploadReservationService);
