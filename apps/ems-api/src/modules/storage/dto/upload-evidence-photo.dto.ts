import { IsEnum, IsOptional } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';
import { StorageCategory } from '../storage.service';

// Multipart text fields alongside the "file" part -- multer parses these
// into req.body before Nest's ValidationPipe runs, so this DTO validates
// exactly like any JSON body would.
export class UploadEvidencePhotoDto {
  @IsEnum(StorageCategory)
  category: StorageCategory;

  @IsUuidLike()
  employeeId: string;

  // claude_prompt.txt (v170 -- Backend Attendance Photo Upload Idempotency
  // Implementation): optional and additive -- a caller that omits this
  // field entirely gets exactly today's existing, non-idempotent
  // behavior (StorageController.upload() branches on its absence). Same
  // "well-formed uuid, any version" validator as `employeeId` above, for
  // consistency within this one DTO -- the value is client-generated
  // (e.g. via Flutter's `uuid` package), never server-assigned.
  @IsOptional()
  @IsUuidLike()
  uploadRequestId?: string;
}
