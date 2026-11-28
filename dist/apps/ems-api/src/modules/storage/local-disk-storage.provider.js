"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LocalDiskStorageProvider = void 0;
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path_1 = require("path");
// claude_prompt.txt (v170, naming scheme per v168 §3): temp artifacts
// written by `publishIfAbsent` live alongside the final file they are
// staging for, named `{uploadRequestId}.g{leaseGeneration}.{randomSuffix}.tmp`
// -- fully anchored, so `cleanupTempArtifacts` never partially parses or
// guesses at a filename it does not fully recognize. The two UUID-shaped
// segments mirror this codebase's own existing UUID_SHAPE pattern
// (common/is-uuid-like.ts) rather than inventing a new one.
const TEMP_ARTIFACT_PATTERN = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.g(\d+)\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.tmp$/i;
// The default (and, today, only) StorageProvider. Rooted at an env override
// (STORAGE_LOCAL_ROOT, for deployments that want the upload directory
// somewhere specific) or, failing that, a directory relative to wherever
// this process actually runs from (process.cwd(), which is the ems-backend
// package root under `npm run start`) -- never a hardcoded absolute path,
// Windows or otherwise, per the task's own instruction.
let LocalDiskStorageProvider = class LocalDiskStorageProvider {
    constructor() {
        this.root = (0, path_1.resolve)(process.env.STORAGE_LOCAL_ROOT || (0, path_1.resolve)(process.cwd(), 'storage-data'));
    }
    // Rejects a key that would resolve outside the storage root (e.g. a
    // "../../etc/passwd"-shaped key) -- defense in depth alongside
    // StorageService's own "no .. in the key" check.
    resolveKeyPath(key) {
        const full = (0, path_1.resolve)(this.root, key);
        if (full !== this.root && !full.startsWith(this.root + path_1.sep)) {
            throw new Error(`storage key escapes storage root: ${key}`);
        }
        return full;
    }
    async save(key, buffer) {
        const path = this.resolveKeyPath(key);
        await fs_1.promises.mkdir((0, path_1.dirname)(path), { recursive: true });
        await fs_1.promises.writeFile(path, buffer);
    }
    async read(key) {
        try {
            return await fs_1.promises.readFile(this.resolveKeyPath(key));
        }
        catch {
            return null;
        }
    }
    // [Restore access_scope, make it editable, add profile photo upload,
    // claude_prompt.txt] A missing file is not an error here (the profile
    // photo being replaced/removed may already be gone, or this provider may
    // be swapped in after some keys were written elsewhere) -- same
    // `read`-style "forgiving" shape, ENOENT swallowed, any other error
    // (e.g. a permissions problem) still surfaces.
    async delete(key) {
        try {
            await fs_1.promises.unlink(this.resolveKeyPath(key));
        }
        catch (err) {
            if (err?.code !== 'ENOENT')
                throw err;
        }
    }
    // [Storage Authorization + Attendance Photo Integration, claude_prompt.txt
    // v151] Same root-escape guard as `read`/`delete`; a key that escapes the
    // root or doesn't exist is simply "doesn't exist" here, never a thrown
    // error -- this is a existence probe, not a read.
    async exists(key) {
        try {
            await fs_1.promises.access(this.resolveKeyPath(key));
            return true;
        }
        catch {
            return false;
        }
    }
    // claude_prompt.txt (v170, design per v166/v167/v168 -- PROGRESS_LOG.md):
    // write to a temp path in the SAME directory as the final key (guarantees
    // same-filesystem, required for fs.link to be atomic at all -- v167
    // Critical Scenario 2), then publish via fs.link rather than fs.rename.
    // Deliberately NO "does the final path already exist" check before the
    // link call -- that would be a check-then-act race (v167: "do not assume
    // a check-then-rename sequence is atomic"), and the exact same reasoning
    // applies to a check-then-link sequence. fs.link's own EEXIST-on-conflict
    // behavior IS the atomicity; nothing here second-guesses it beforehand.
    async publishIfAbsent(key, buffer, identity) {
        const finalPath = this.resolveKeyPath(key);
        const dir = (0, path_1.dirname)(finalPath);
        await fs_1.promises.mkdir(dir, { recursive: true });
        const tempPath = (0, path_1.join)(dir, `${identity.uploadRequestId}.g${identity.leaseGeneration}.${(0, crypto_1.randomUUID)()}.tmp`);
        await fs_1.promises.writeFile(tempPath, buffer);
        try {
            await fs_1.promises.link(tempPath, finalPath);
        }
        catch (err) {
            const code = err?.code;
            // Best-effort: this temp file will never be linked now, under either
            // outcome below -- clean it up so it doesn't linger for the cleanup
            // sweep to find later. Swallowed deliberately: a failure to remove
            // the temp file must never mask the ORIGINAL link error/conflict.
            await fs_1.promises.unlink(tempPath).catch(() => undefined);
            if (code === 'EEXIST') {
                return 'conflict';
            }
            // claude_prompt.txt (v167 §5, v170 "fail closed"): EXDEV, unsupported
            // hard links (ENOTSUP/EPERM-shaped), or any other unexpected
            // filesystem error -- NEVER caught and converted into a fallback to
            // an overwrite-capable primitive. Rethrown as-is for the caller to
            // treat as a hard failure of this publish attempt.
            throw err;
        }
        // Success: the final file is now correct and complete, atomically, by
        // construction. Removing the temp name is best-effort cleanup only --
        // even if this specific unlink fails, the final file's content is
        // already fully correct and independent of this name (hard-link
        // reference counting -- v167 §3/§4), and the short-cycle temp sweep
        // (cleanupTempArtifacts below) will find and remove it later.
        await fs_1.promises.unlink(tempPath).catch(() => undefined);
        return 'published';
    }
    // claude_prompt.txt (v170, design per v168 §3-4): enumerates every
    // temp-artifact-shaped filename under the storage root, parses each with
    // the SAME fully-anchored pattern used to name them, and defers every
    // actual deletion decision to the caller's `isEligible` callback -- this
    // provider has no database access and makes no eligibility judgment of
    // its own beyond "does this filename match the exact expected shape."
    // `recursive: true` (Node 20+, available here -- confirmed via `node
    // --version` this round) walks every category/employeeId/date
    // subdirectory under the root in one pass.
    async cleanupTempArtifacts(isEligible) {
        const summary = { scanned: 0, deleted: 0, skipped: 0 };
        let entries;
        try {
            entries = await fs_1.promises.readdir(this.root, { recursive: true });
        }
        catch (err) {
            if (err?.code === 'ENOENT') {
                // Storage root doesn't exist yet (nothing has ever been uploaded)
                // -- nothing to sweep, not an error.
                return summary;
            }
            throw err;
        }
        for (const relativePath of entries) {
            const filename = relativePath.split(/[\\/]/).pop() ?? relativePath;
            const match = TEMP_ARTIFACT_PATTERN.exec(filename);
            if (!match) {
                // claude_prompt.txt (v168 §3, v170 §2): unknown/malformed
                // filenames are left untouched entirely -- not counted as
                // "skipped" eligibility candidates, since they were never
                // recognized as this provider's own temp artifacts in the first
                // place. (`entries` includes every final, non-temp file too --
                // this is the expected, overwhelming majority of the non-matches.)
                continue;
            }
            summary.scanned++;
            const identity = {
                uploadRequestId: match[1],
                leaseGeneration: Number(match[2]),
            };
            const eligible = await isEligible(identity);
            if (!eligible) {
                summary.skipped++;
                continue;
            }
            const fullPath = (0, path_1.join)(this.root, relativePath);
            await fs_1.promises.unlink(fullPath).catch((err) => {
                if (err?.code !== 'ENOENT')
                    throw err;
            });
            summary.deleted++;
        }
        return summary;
    }
};
exports.LocalDiskStorageProvider = LocalDiskStorageProvider;
exports.LocalDiskStorageProvider = LocalDiskStorageProvider = __decorate([
    (0, common_1.Injectable)()
], LocalDiskStorageProvider);
