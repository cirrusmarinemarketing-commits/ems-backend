import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { UserInviteService } from './invites.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('user-access/invites')
export class UserInviteController {
  constructor(private readonly service: UserInviteService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`UserInvite ${id} not found`);
    return record;
  }
}
