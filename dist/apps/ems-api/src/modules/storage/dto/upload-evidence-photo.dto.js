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
Object.defineProperty(exports, "__esModule", { value: true });
exports.UploadEvidencePhotoDto = void 0;
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../common/is-uuid-like");
const storage_service_1 = require("../storage.service");
// Multipart text fields alongside the "file" part -- multer parses these
// into req.body before Nest's ValidationPipe runs, so this DTO validates
// exactly like any JSON body would.
class UploadEvidencePhotoDto {
}
exports.UploadEvidencePhotoDto = UploadEvidencePhotoDto;
__decorate([
    (0, class_validator_1.IsEnum)(storage_service_1.StorageCategory),
    __metadata("design:type", String)
], UploadEvidencePhotoDto.prototype, "category", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], UploadEvidencePhotoDto.prototype, "employeeId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], UploadEvidencePhotoDto.prototype, "uploadRequestId", void 0);
