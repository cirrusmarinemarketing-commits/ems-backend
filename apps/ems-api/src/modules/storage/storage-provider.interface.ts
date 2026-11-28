// The storage-provider abstraction the task asks for: "keep the
// implementation storage-provider agnostic ... so local filesystem storage
// can later be replaced by S3/R2/etc." StorageService (storage.service.ts)
// is the only thing the rest of the app ever calls; swapping providers means
// binding a different class to STORAGE_PROVIDER in storage.module.ts,
// nothing else changes.
export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');

// claude_prompt.txt (v170 -- Backend Attendance Photo Upload Idempotency
// Implementation): the (uploadRequestId, leaseGeneration) pair a caller
// supplies so a provider can name its own internal staging artifacts in a
// way a later cleanup pass can parse back out -- see
// `publishIfAbsent`/`cleanupTempArtifacts` below. Deliberately just these
// two fields: the provider decides everything else about how (or whether)
// it stages anything at all.
export interface PublishIdentity {
  uploadRequestId: string;
  leaseGeneration: number;
}

export type PublishIfAbsentResult = 'published' | 'conflict';

export interface TempArtifactCleanupSummary {
  scanned: number;
  deleted: number;
  skipped: number;
}

export interface StorageProvider {
  save(key: string, buffer: Buffer): Promise<void>;
  read(key: string): Promise<Buffer | null>;
  // [Restore access_scope, make it editable, add profile photo upload,
  // claude_prompt.txt] Added for profile-photo replace/remove (decision 3:
  // "deletes the previous file"). A no-op (not an error) if the key
  // doesn't exist -- same forgiving shape as `read` returning null rather
  // than throwing.
  delete(key: string): Promise<void>;
  // [Storage Authorization + Attendance Photo Integration, claude_prompt.txt
  // v151] Existence check without reading the file's bytes -- used to
  // validate a client-supplied storage key actually references an uploaded
  // file (task §5.2) without paying the cost of reading a full image just
  // to discard it.
  exists(key: string): Promise<boolean>;
  // claude_prompt.txt (v170, design per v166/v167/v168 -- PROGRESS_LOG.md):
  // an atomic, no-overwrite publish, used exclusively by
  // AttendancePhotoUploadReservationService. This is a CONTRACT, not an
  // implementation: if `key` does not yet exist, the provider must create
  // it with exactly `buffer`'s bytes and return 'published'; if `key`
  // already exists, the provider must leave it completely untouched and
  // return 'conflict' -- never overwrite, never partially write, under any
  // circumstance. How a provider satisfies this is its own concern.
  // `LocalDiskStorageProvider` uses write-to-temp-then-`fs.link()` (the
  // only mechanism the design review series found to be genuinely atomic
  // and non-overwriting on both Windows and POSIX through Node's standard
  // `fs` module -- v167 Critical Scenario 2); a future S3/R2 provider
  // could instead use a conditional PUT. Callers never need to know which.
  publishIfAbsent(key: string, buffer: Buffer, identity: PublishIdentity): Promise<PublishIfAbsentResult>;
  // claude_prompt.txt (v170, design per v168 §3-4): sweeps provider-internal
  // staging artifacts left behind by a `publishIfAbsent` call that never
  // completed (crash, abandoned attempt, lease steal). The provider alone
  // decides how such artifacts are represented, discovered, and physically
  // removed; it has no database access and must not be given any. For each
  // candidate it discovers, it calls `isEligible` exactly once with that
  // candidate's own parsed `PublishIdentity`, and deletes it if and only if
  // `isEligible` resolves `true`. The caller (`AttendancePhotoUploadCleanup
  // Service`) is the only thing that knows the database-state rules for
  // whether a specific identity is actually safe to delete -- see that
  // service's own file for the exact, freshly-re-read-per-candidate logic.
  cleanupTempArtifacts(isEligible: (identity: PublishIdentity) => Promise<boolean>): Promise<TempArtifactCleanupSummary>;
}
