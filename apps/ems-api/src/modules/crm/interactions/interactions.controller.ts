import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { InteractionService } from './interactions.service';
import { CreateInteractionDto } from './dto/create-interaction.dto';
import { UpdateInteractionDto } from './dto/update-interaction.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

@Controller('crm/interactions')
export class InteractionController {
  constructor(private readonly service: InteractionService) {}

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
    if (!record) throw new NotFoundException(`Interaction ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('crm.create')
  @Post()
  create(@Body() dto: CreateInteractionDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('crm.update')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateInteractionDto) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`Interaction ${id} not found`);
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('crm.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`Interaction ${id} not found`);
    await this.service.remove(id);
  }
}
