import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { RoleService } from './roles.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { ReplaceRolePermissionsDto } from './dto/replace-role-permissions.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

const UUID_PARAM = ':id';

@Controller('settings/roles')
export class RoleController {
  constructor(private readonly service: RoleService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('settings.read')
  // GET /settings/roles
  // GET /settings/roles?departmentId=...
  // GET /settings/roles?systemOnly=true
  @Get()
  findAll(
    @Query('departmentId') departmentId?: string,
    @Query('systemOnly') systemOnly?: string,
  ) {
    return this.service.findAllWithUserCounts(departmentId, systemOnly === 'true');
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('settings.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOneWithUserCount(id);
    if (!record) throw new NotFoundException(`Role ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('settings.read')
  @Get(`${UUID_PARAM}/permissions`)
  getGrantedPermissionIds(@Param('id') id: string) {
    return this.service.findGrantedPermissionIds(id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('settings.update')
  @Post()
  create(@Body() dto: CreateRoleDto, @CurrentUser() user: User) {
    return this.service.create(dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('settings.update')
  @Patch(UUID_PARAM)
  update(@Param('id') id: string, @Body() dto: UpdateRoleDto) {
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('settings.update')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    await this.service.remove(id);
  }

  // Full-replace set -- see RoleService.replacePermissions for the
  // diff-and-apply transaction and the settings.update survival guardrail.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('settings.update')
  @Put(`${UUID_PARAM}/permissions`)
  @HttpCode(204)
  async replacePermissions(@Param('id') id: string, @Body() dto: ReplaceRolePermissionsDto) {
    await this.service.replacePermissions(id, dto.permissionIds);
  }
}
