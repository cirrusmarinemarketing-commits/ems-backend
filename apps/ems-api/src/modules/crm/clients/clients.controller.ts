import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ClientService } from './clients.service';
import { CreateClientDto } from './dto/create-client.dto';
import { UpdateClientDto } from './dto/update-client.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

const UUID_PARAM = ':id';

@Controller('crm/clients')
export class ClientController {
  constructor(private readonly service: ClientService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('crm.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('crm.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`Client ${id} not found`);
    return record;
  }

  // Clients page: createdBy is no longer client-supplied -- derived from the
  // authenticated user, same pattern as sales/quotations's create() (see
  // quotations.controller.ts). A request body that still sends `createdBy`
  // now gets a clean 400 from the global ValidationPipe's
  // whitelist/forbidNonWhitelisted (main.ts), since CreateClientDto no
  // longer declares that property at all.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('crm.create')
  @Post()
  create(@Body() dto: CreateClientDto, @CurrentUser() user: User) {
    return this.service.create(dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('crm.update')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateClientDto) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`Client ${id} not found`);
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('crm.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`Client ${id} not found`);
    await this.service.remove(id);
  }
}
