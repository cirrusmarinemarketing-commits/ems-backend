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
exports.InventoryUploadsController = void 0;
/// <reference types="multer" />
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const storage_service_1 = require("../../storage/storage.service");
const jwt_auth_guard_1 = require("../../auth/guards/jwt-auth.guard");
const current_user_decorator_1 = require("../../auth/decorators/current-user.decorator");
const user_entity_1 = require("../../user-access/entities/user.entity");
// claude_prompt.txt ("Round 7"), Task 6: "one upload endpoint that
// accepts an image file and returns the stored path, and a way for the
// frontend to display a stored image... Protect it only with the
// existing authentication (no permission check)." Reuses StorageService/
// LocalDiskStorageProvider's exact convention (same key format, same
// save/read/content-type logic) -- deliberately its own controller, not
// StorageController's existing routes, since those routes' per-category
// permission-delegation logic (UPLOAD_DELEGATION_PERMISSION,
// DOWNLOAD_DELEGATION_PERMISSIONS) has no meaning for a part image or a
// request evidence image that any authenticated user may view -- adding
// a case there would mean changing an existing endpoint's behavior,
// which this round's own rule forbids ("Do not change any other
// endpoint's behavior for this").
let InventoryUploadsController = class InventoryUploadsController {
    constructor(storageService) {
        this.storageService = storageService;
    }
    async upload(user, file) {
        return this.storageService.saveUpload(storage_service_1.StorageCategory.INVENTORY, user.id, file);
    }
    // Wildcard route, same reason as StorageController's own: a storage key
    // contains slashes (category/userId/date/filename).
    async getFile(req, res) {
        const pathParam = req.params['path'];
        const key = Array.isArray(pathParam) ? pathParam.join('/') : pathParam;
        const buffer = await this.storageService.read(key);
        if (!buffer)
            throw new common_1.NotFoundException(`No stored file for key ${key}`);
        res.set({ 'Content-Type': this.storageService.contentTypeFor(key), 'Cache-Control': 'private, max-age=31536000, immutable' });
        return new common_1.StreamableFile(buffer);
    }
};
exports.InventoryUploadsController = InventoryUploadsController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: storage_service_1.MAX_UPLOAD_BYTES } })),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.UploadedFile)(new common_1.ParseFilePipeBuilder()
        .addFileTypeValidator({ fileType: storage_service_1.ALLOWED_IMAGE_MIME_PATTERN })
        .addMaxSizeValidator({ maxSize: storage_service_1.MAX_UPLOAD_BYTES })
        .build({ errorHttpStatusCode: common_1.HttpStatus.BAD_REQUEST }))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [user_entity_1.User, Object]),
    __metadata("design:returntype", Promise)
], InventoryUploadsController.prototype, "upload", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)('{*path}'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], InventoryUploadsController.prototype, "getFile", null);
exports.InventoryUploadsController = InventoryUploadsController = __decorate([
    (0, common_1.Controller)('inventory/uploads'),
    __metadata("design:paramtypes", [storage_service_1.StorageService])
], InventoryUploadsController);
