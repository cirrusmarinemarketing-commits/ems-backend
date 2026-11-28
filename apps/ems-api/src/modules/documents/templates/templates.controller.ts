import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { DocTemplateService } from './templates.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('documents/templates')
export class DocTemplateController {
  constructor(private readonly service: DocTemplateService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('documents.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('documents.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`DocTemplate ${id} not found`);
    return record;
  }
}
