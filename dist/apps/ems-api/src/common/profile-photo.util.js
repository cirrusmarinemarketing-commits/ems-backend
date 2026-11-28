"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROFILE_PHOTO_MIME_PATTERN = exports.PROFILE_PHOTO_MAX_BYTES = void 0;
exports.uploadProfilePhoto = uploadProfilePhoto;
exports.removeProfilePhoto = removeProfilePhoto;
const common_1 = require("@nestjs/common");
const storage_service_1 = require("../modules/storage/storage.service");
// [Restore access_scope, make it editable, add profile photo upload,
// claude_prompt.txt] "One shared service" (decision 3) used by both
// TeamMemberService and UserAccessService -- same pattern as
// common/user-deletion.util.ts (a plain function taking the caller's own
// DataSource/StorageService, not a second injectable with its own
// repository). Both entities map the exact same underlying core.users
// table, so this operates on it directly rather than needing to know
// which entity class is asking.
exports.PROFILE_PHOTO_MAX_BYTES = 2 * 1024 * 1024; // 2 MB, per the task's own limit
// JPG/PNG/WebP only -- deliberately narrower than storage.service.ts's own
// ALLOWED_IMAGE_MIME_PATTERN (which also allows gif, for a different
// feature's own looser rule); real content-type checking happens via
// @nestjs/common's FileTypeValidator + the `file-type` package (magic-byte
// sniffing, confirmed installed), not the client-declared mimetype alone --
// see each controller's own ParseFilePipeBuilder call.
exports.PROFILE_PHOTO_MIME_PATTERN = /^image\/(jpeg|png|webp)$/;
async function currentProfile(dataSource, personId) {
    const rows = await dataSource.query(`SELECT profile FROM core.users WHERE id = $1`, [personId]);
    if (rows.length === 0)
        throw new common_1.NotFoundException(`Person ${personId} not found`);
    return rows[0].profile;
}
// Uploads the new file, writes its storage key into `profile`, then
// deletes whatever file the PREVIOUS `profile` value pointed at (if any) --
// in that order, so a failure partway never leaves `profile` pointing at a
// file that's already been deleted.
async function uploadProfilePhoto(dataSource, storageService, personId, file) {
    const previous = await currentProfile(dataSource, personId);
    const { storageKey } = await storageService.saveUpload(storage_service_1.StorageCategory.PROFILE_PHOTO, personId, file);
    await dataSource.query(`UPDATE core.users SET profile = $1 WHERE id = $2`, [storageKey, personId]);
    if (previous)
        await storageService.delete(previous);
    return storageKey;
}
async function removeProfilePhoto(dataSource, storageService, personId) {
    const previous = await currentProfile(dataSource, personId);
    await dataSource.query(`UPDATE core.users SET profile = NULL WHERE id = $1`, [personId]);
    if (previous)
        await storageService.delete(previous);
}
