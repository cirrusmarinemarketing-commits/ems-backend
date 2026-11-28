/// <reference types="multer" />
import {
  Controller,
  Get,
  HttpStatus,
  NotFoundException,
  ParseFilePipeBuilder,
  Post,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { StorageService, StorageCategory, ALLOWED_IMAGE_MIME_PATTERN, MAX_UPLOAD_BYTES } from '../../storage/storage.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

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
@Controller('inventory/uploads')
export class InventoryUploadsController {
  constructor(private readonly storageService: StorageService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  async upload(
    @CurrentUser() user: User,
    @UploadedFile(
      new ParseFilePipeBuilder()
        .addFileTypeValidator({ fileType: ALLOWED_IMAGE_MIME_PATTERN })
        .addMaxSizeValidator({ maxSize: MAX_UPLOAD_BYTES })
        .build({ errorHttpStatusCode: HttpStatus.BAD_REQUEST }),
    )
    file: Express.Multer.File,
  ): Promise<{ storageKey: string }> {
    return this.storageService.saveUpload(StorageCategory.INVENTORY, user.id, file);
  }

  // Wildcard route, same reason as StorageController's own: a storage key
  // contains slashes (category/userId/date/filename).
  @UseGuards(JwtAuthGuard)
  @Get('{*path}')
  async getFile(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const pathParam = (req.params as Record<string, string | string[]>)['path'];
    const key = Array.isArray(pathParam) ? pathParam.join('/') : pathParam;

    const buffer = await this.storageService.read(key);
    if (!buffer) throw new NotFoundException(`No stored file for key ${key}`);
    res.set({ 'Content-Type': this.storageService.contentTypeFor(key), 'Cache-Control': 'private, max-age=31536000, immutable' });
    return new StreamableFile(buffer);
  }
}
