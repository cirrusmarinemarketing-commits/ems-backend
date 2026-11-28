import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ClientAccessTokenService } from './access-tokens.service';
import { CreateClientAccessTokenDto } from './dto/create-client-access-token.dto';
import { UpdateClientAccessTokenDto } from './dto/update-client-access-token.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

@Controller('portal/access-tokens')
export class ClientAccessTokenController {
  constructor(private readonly service: ClientAccessTokenService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('portal.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('portal.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`ClientAccessToken ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('portal.create')
  @Post()
  create(@Body() dto: CreateClientAccessTokenDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('portal.update')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateClientAccessTokenDto) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`ClientAccessToken ${id} not found`);
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('portal.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`ClientAccessToken ${id} not found`);
    await this.service.remove(id);
  }
}
