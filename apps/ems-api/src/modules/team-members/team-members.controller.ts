/// <reference types="multer" />
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  NotFoundException,
  Param,
  ParseFilePipeBuilder,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { TeamMemberService } from './team-members.service';
import { CreateTeamMemberDto } from './dto/create-team-member.dto';
import { UpdateTeamMemberDto } from './dto/update-team-member.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../user-access/entities/user.entity';
import { PROFILE_PHOTO_MAX_BYTES, PROFILE_PHOTO_MIME_PATTERN } from '../../common/profile-photo.util';

const UUID_PARAM = ':id';

@Controller('team-members')
export class TeamMemberController {
  constructor(private readonly service: TeamMemberService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('team_members.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('team_members.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`TeamMember ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('team_members.create')
  @Post()
  create(@Body() dto: CreateTeamMemberDto, @CurrentUser() currentUser: User) {
    return this.service.create(dto, currentUser.id);
  }

  // [Employee CRUD closure] Deactivate (status: 'inactive' via this same
  // PATCH) is still the normal path for an employee WITH history -- see
  // DELETE below for the no-history case that's actually a hard delete.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('team_members.update')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateTeamMemberDto) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`TeamMember ${id} not found`);
    return this.service.update(id, dto);
  }

  // [Employee CRUD closure] Hard-deletes only an employee with zero
  // history (TeamMemberService.remove's own catalog-driven check) --
  // otherwise a 409 telling the caller to deactivate instead. Unlike
  // PATCH above, no pre-check here: TeamMemberService.remove is the one
  // place that orders "caller deleting their own row" (400) BEFORE
  // "target missing/not an employee" (404), on purpose (a non-employee
  // login deleting its own row should get 400, not 404) -- a controller
  // pre-check would reorder that for exactly this one edge case.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('team_members.delete')
  @Delete(UUID_PARAM)
  async remove(@Param('id') id: string, @CurrentUser() currentUser: User) {
    await this.service.remove(id, currentUser.id);
    return { id, deleted: true };
  }

  // [Restore access_scope, make it editable, add profile photo upload,
  // claude_prompt.txt] One file, JPG/PNG/WebP, <=2MB, checked by actual
  // file content (magic numbers via the `file-type` package, confirmed
  // installed -- not just the client-declared mimetype/extension), same
  // ParseFilePipeBuilder pattern storage.controller.ts already uses for
  // its own (differently-limited) evidence-photo upload. Gated on
  // team_members.update, same permission PATCH already requires.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('team_members.update')
  @Post(`${UUID_PARAM}/photo`)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: PROFILE_PHOTO_MAX_BYTES } }))
  async uploadPhoto(
    @Param('id') id: string,
    @UploadedFile(
      new ParseFilePipeBuilder()
        .addFileTypeValidator({ fileType: PROFILE_PHOTO_MIME_PATTERN })
        .addMaxSizeValidator({ maxSize: PROFILE_PHOTO_MAX_BYTES })
        .build({ errorHttpStatusCode: HttpStatus.BAD_REQUEST }),
    )
    file: Express.Multer.File,
  ) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`TeamMember ${id} not found`);
    return this.service.uploadPhoto(id, file);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('team_members.update')
  @Delete(`${UUID_PARAM}/photo`)
  async removePhoto(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`TeamMember ${id} not found`);
    return this.service.removePhoto(id);
  }
}
