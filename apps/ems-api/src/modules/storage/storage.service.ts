import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { extname } from 'path';
import {
  PublishIdentity,
  PublishIfAbsentResult,
  STORAGE_PROVIDER,
  StorageProvider,
  TempArtifactCleanupSummary,
} from './storage-provider.interface';
import { toBangkokDateKey } from '../../common/bangkok-time.util';
import { UUID_SHAPE } from '../../common/is-uuid-like';

// Reuses the exact three categories the task names -- attendance/{employeeId}/{date}/...,
// job-checkin/{employeeId}/{date}/..., job-checkout/{employeeId}/{date}/... --
// mapping 1:1 onto the two existing concepts this evidence gets attached to:
// Employee Attendance (hr.clock_attendance.selfie_storage_key) and
// Technician Job Check-in/Check-out (hr.work_sessions.check_in_selfie_storage_key /
// check_out_selfie_storage_key).
//
// [Technician Report photo upload] TECHNICIAN_REPORT added for
// operations.technician_reports.photos (a jsonb {url, caption}[] array --
// see PhotoListField.tsx) -- a genuinely distinct evidence concept from the
// three above (report photo documentation, not attendance/check-in/
// check-out evidence), reusing the SAME upload/retrieval infrastructure
// (StorageService/StorageProvider/GET /storage/files) rather than a new
// storage system.
export enum StorageCategory {
  ATTENDANCE = 'attendance',
  JOB_CHECKIN = 'job-checkin',
  JOB_CHECKOUT = 'job-checkout',
  TECHNICIAN_REPORT = 'technician-report',
  // [Restore access_scope, make it editable, add profile photo upload,
  // claude_prompt.txt] A person's profile picture (core.users.profile) --
  // reuses this same upload/retrieval infrastructure rather than a new
  // storage system, per the task's own instruction to reuse what exists.
  PROFILE_PHOTO = 'profile-photo',
  // claude_prompt.txt ("Round 7"), Task 6: part images and request
  // evidence images -- reuses this same upload/retrieval infrastructure
  // ("reuse its convention for storage location and serving"), via a new,
  // separate, minimal controller (inventory/uploads), not this module's
  // own StorageController -- that controller's per-category permission-
  // delegation logic doesn't apply here at all ("protect it only with the
  // existing authentication, no permission check").
  INVENTORY = 'inventory',
}

const EXT_TO_CONTENT_TYPE: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB -- a phone selfie photo, not a document upload
export const ALLOWED_IMAGE_MIME_PATTERN = /^image\/(jpeg|png|webp|gif)$/;

@Injectable()
export class StorageService {
  constructor(@Inject(STORAGE_PROVIDER) private readonly provider: StorageProvider) {}

  // Dynamic, server-generated key -- never the client's filename or path
  // verbatim, and never trusts a client-supplied date (mirrors this
  // codebase's existing "every timestamp is server-stamped" rule for
  // attendance/work-session events). Format:
  // {category}/{employeeId}/{YYYY-MM-DD}/{uuid}{ext}
  async saveUpload(
    category: StorageCategory,
    employeeId: string,
    file: { buffer: Buffer; originalname?: string; mimetype: string },
  ): Promise<{ storageKey: string }> {
    const ext = this.extensionFor(file);
    const dateKey = toBangkokDateKey(new Date());
    const storageKey = `${category}/${employeeId}/${dateKey}/${randomUUID()}${ext}`;
    await this.provider.save(storageKey, file.buffer);
    return { storageKey };
  }

  // claude_prompt.txt (v170): was private; made public (behavior
  // unchanged) so AttendancePhotoUploadReservationService can compute the
  // same extension a plain saveUpload() would, without duplicating this
  // mapping -- "avoid duplicating fragile path logic across call sites"
  // applied to the reservation flow's own stable-key construction below.
  extensionFor(file: { originalname?: string; mimetype: string }): string {
    const fromName = extname(file.originalname ?? '').toLowerCase();
    if (fromName && EXT_TO_CONTENT_TYPE[fromName]) return fromName;
    return MIME_TO_EXT[file.mimetype] ?? '.bin';
  }

  // claude_prompt.txt (v170, design per v169 §1/§6 "the date and extension
  // are frozen at reservation time"): called exactly once, only when
  // AttendancePhotoUploadReservationService is about to attempt a FRESH
  // reservation INSERT -- never recomputed on a conflict/retry, which
  // reuses whatever `storage_key` the existing row already has instead.
  // Deliberately uses `uploadRequestId` as the filename component (not a
  // fresh randomUUID(), unlike plain saveUpload()) so the key is stable
  // and reproducible for the SAME identity across every retry.
  buildReservedStorageKey(category: StorageCategory, employeeId: string, uploadRequestId: string, file: { originalname?: string; mimetype: string }): string {
    const ext = this.extensionFor(file);
    const dateKey = toBangkokDateKey(new Date());
    return `${category}/${employeeId}/${dateKey}/${uploadRequestId}${ext}`;
  }

  contentTypeFor(storageKey: string): string {
    return EXT_TO_CONTENT_TYPE[extname(storageKey).toLowerCase()] ?? 'application/octet-stream';
  }

  async read(storageKey: string): Promise<Buffer | null> {
    // Belt-and-suspenders alongside LocalDiskStorageProvider's own
    // root-escape guard -- reject obviously-hostile keys before they ever
    // reach a provider.
    if (!storageKey || storageKey.includes('..')) {
      throw new BadRequestException('Invalid storage key');
    }
    return this.provider.read(storageKey);
  }

  // [Storage Authorization + Attendance Photo Integration, claude_prompt.txt
  // v151] Same validity guard as `read`, but a boolean existence probe --
  // used by AppAttendanceService to confirm a client-supplied storage key
  // actually references an uploaded file (task §5.2) without reading its
  // bytes.
  async exists(storageKey: string): Promise<boolean> {
    if (!storageKey || storageKey.includes('..')) return false;
    return this.provider.exists(storageKey);
  }

  // [Storage Authorization + Attendance Photo Integration, claude_prompt.txt
  // v151] Storage keys are self-describing by construction (saveUpload's
  // own `{category}/{employeeId}/{YYYY-MM-DD}/{uuid}{ext}` format) -- this
  // is the one place that structure is parsed back out, so both
  // StorageController's download authorization and any consumer validating
  // a client-supplied key (e.g. AppAttendanceService) resolve ownership the
  // same way, rather than each re-implementing their own path-splitting.
  // Deliberately does NOT consult the filesystem or a database -- this is a
  // pure, cheap structural check; callers that also need to confirm the
  // file actually exists call `exists()` separately.
  parseStorageKey(key: string): { category: StorageCategory; employeeId: string } | null {
    if (typeof key !== 'string') return null;
    const segments = key.split('/');
    if (segments.length !== 4) return null;
    const [category, employeeId, dateSegment, filename] = segments;
    if (!Object.values(StorageCategory).includes(category as StorageCategory)) return null;
    if (!UUID_SHAPE.test(employeeId)) return null;
    if (!dateSegment || !filename) return null;
    return { category: category as StorageCategory, employeeId };
  }

  // [Restore access_scope, make it editable, add profile photo upload,
  // claude_prompt.txt] Same key-validation belt-and-suspenders as `read`.
  async delete(storageKey: string): Promise<void> {
    if (!storageKey || storageKey.includes('..')) {
      throw new BadRequestException('Invalid storage key');
    }
    await this.provider.delete(storageKey);
  }

  // claude_prompt.txt (v170): thin passthroughs, same validity guard as
  // `read`/`delete`/`exists` -- StorageService stays the single entry
  // point every caller depends on (storage.module.ts's own stated design
  // goal), even though these two methods exist only to support
  // AttendancePhotoUploadReservationService today.
  async publishIfAbsent(storageKey: string, buffer: Buffer, identity: PublishIdentity): Promise<PublishIfAbsentResult> {
    if (!storageKey || storageKey.includes('..')) {
      throw new BadRequestException('Invalid storage key');
    }
    return this.provider.publishIfAbsent(storageKey, buffer, identity);
  }

  async cleanupTempArtifacts(isEligible: (identity: PublishIdentity) => Promise<boolean>): Promise<TempArtifactCleanupSummary> {
    return this.provider.cleanupTempArtifacts(isEligible);
  }
}
