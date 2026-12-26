import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseFilePipeBuilder,
  Patch,
  Post,
  Put,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';

import { UserAccessService } from './user-access.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ReplaceUserRolesDto } from './dto/replace-user-roles.dto';
import { ConvertToSystemAccountDto } from './dto/convert-to-system-account.dto';
import { ConvertToDepartmentMemberDto } from './dto/convert-to-department-member.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';

import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsService } from '../auth/permissions.service';

import { User } from './entities/user.entity';

import {
  PROFILE_PHOTO_MAX_BYTES,
  PROFILE_PHOTO_MIME_PATTERN,
} from '../../common/profile-photo.util';

const UUID_PARAM = ':id';

@Controller('user-access')
export class UserAccessController {
  constructor(
    private readonly userAccessService: UserAccessService,
    private readonly permissionsService: PermissionsService,
  ) {}

  // --------------------------------------------------
  // USER QUERIES
  // --------------------------------------------------

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.read')
  @Get('users')
  findAllUsers() {
    return this.userAccessService.findAllUsers();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.read')
  @Get(`users/${UUID_PARAM}/details`)
  findUserDetails(@Param('id') id: string) {
    return this.userAccessService.findUserDetails(id);
  }

  // --------------------------------------------------
  // USER ROLE QUERIES
  // --------------------------------------------------

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.read')
  @Get('users/roles')
  findAllUserRoleAssignments() {
    return this.userAccessService.findAllUserRoleAssignments();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.read')
  @Get(`users/${UUID_PARAM}/roles`)
  findRoleIdsForUser(@Param('id') id: string) {
    return this.userAccessService.findRoleIdsForUser(id);
  }

  // --------------------------------------------------
  // CREATE USER
  // --------------------------------------------------

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.create')
  @Post('users')
  createUser(
    @Body() dto: CreateUserDto,
    @CurrentUser() currentUser: User,
  ) {
    return this.userAccessService.createUser(
      dto,
      currentUser.id,
    );
  }

  // --------------------------------------------------
  // UPDATE USER
  // --------------------------------------------------

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.update')
  @Patch(`users/${UUID_PARAM}`)
  async updateUser(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() currentUser: User,
  ) {
    const existing =
      await this.userAccessService.findOne(id);

    if (!existing) {
      throw new NotFoundException(
        `User ${id} not found`,
      );
    }

    if (dto.password) {
      await this.permissionsService.assertMayChangePasswordOf(currentUser.id, id);
    }

    return this.userAccessService.updateUser(id, dto);
  }

  // --------------------------------------------------
  // REPLACE USER ROLES
  // --------------------------------------------------

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.update')
  @Put(`users/${UUID_PARAM}/roles`)
  @HttpCode(204)
  async replaceUserRoles(
    @Param('id') id: string,
    @Body() dto: ReplaceUserRolesDto,
    @CurrentUser() user: User,
  ) {
    await this.userAccessService.replaceUserRoles(
      id,
      dto.roleIds,
      user.id,
    );
  }

  // --------------------------------------------------
  // ACCOUNT TYPE CONVERSION
  // --------------------------------------------------

  // [Company/department/role rules, claude_prompt.txt] Rule 6. Same
  // guard/permission as every other account-mutating route on this
  // controller -- an existing guard, not a new one.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.update')
  @Post(`users/${UUID_PARAM}/convert-to-system-account`)
  @HttpCode(204)
  async convertToSystemAccount(
    @Param('id') id: string,
    @Body() dto: ConvertToSystemAccountDto,
    @CurrentUser() user: User,
  ) {
    await this.userAccessService.convertToSystemAccount(
      id,
      dto.roleIds,
      user.id,
      dto.note,
    );
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.update')
  @Post(`users/${UUID_PARAM}/convert-to-department-member`)
  @HttpCode(204)
  async convertToDepartmentMember(
    @Param('id') id: string,
    @Body() dto: ConvertToDepartmentMemberDto,
    @CurrentUser() user: User,
  ) {
    await this.userAccessService.convertToDepartmentMember(
      id,
      dto.departmentId,
      dto.roleIds,
      user.id,
      dto.note,
    );
  }

  // --------------------------------------------------
  // PROFILE PHOTO
  // --------------------------------------------------

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.update')
  @Post(`users/${UUID_PARAM}/photo`)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: PROFILE_PHOTO_MAX_BYTES,
      },
    }),
  )
  async uploadPhoto(
    @Param('id') id: string,
    @UploadedFile(
      new ParseFilePipeBuilder()
        .addFileTypeValidator({
          fileType: PROFILE_PHOTO_MIME_PATTERN,
        })
        .addMaxSizeValidator({
          maxSize: PROFILE_PHOTO_MAX_BYTES,
        })
        .build({
          errorHttpStatusCode: HttpStatus.BAD_REQUEST,
        }),
    )
    file: Express.Multer.File,
  ) {
    const existing =
      await this.userAccessService.findOne(id);

    if (!existing) {
      throw new NotFoundException(
        `User ${id} not found`,
      );
    }

    return this.userAccessService.uploadPhoto(id, file);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.update')
  @Delete(`users/${UUID_PARAM}/photo`)
  async removePhoto(
    @Param('id') id: string,
  ) {
    const existing =
      await this.userAccessService.findOne(id);

    if (!existing) {
      throw new NotFoundException(
        `User ${id} not found`,
      );
    }

    return this.userAccessService.removePhoto(id);
  }

  // --------------------------------------------------
  // DELETE USER
  // --------------------------------------------------

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.delete')
  @Delete(`users/${UUID_PARAM}`)
  async removeUser(
    @Param('id') id: string,
    @CurrentUser() currentUser: User,
  ) {
    await this.userAccessService.removeUser(
      id,
      currentUser.id,
    );

    return {
      id,
      deleted: true,
    };
  }
}
