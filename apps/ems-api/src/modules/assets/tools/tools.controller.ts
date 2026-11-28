import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { ToolService } from './tools.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('assets/tools')
export class ToolController {
  constructor(private readonly service: ToolService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('assets.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('assets.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`Tool ${id} not found`);
    return record;
  }
}
