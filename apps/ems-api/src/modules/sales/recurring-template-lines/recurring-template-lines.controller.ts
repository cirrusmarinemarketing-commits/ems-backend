import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { RecurringTemplateLineService } from './recurring-template-lines.service';
import { CreateRecurringTemplateLineDto } from './dto/create-recurring-template-line.dto';
import { UpdateRecurringTemplateLineDto } from './dto/update-recurring-template-line.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

@Controller('sales/recurring-template-lines')
export class RecurringTemplateLineController {
  constructor(private readonly service: RecurringTemplateLineService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`RecurringTemplateLine ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.create')
  @Post()
  create(@Body() dto: CreateRecurringTemplateLineDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.update')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateRecurringTemplateLineDto) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`RecurringTemplateLine ${id} not found`);
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`RecurringTemplateLine ${id} not found`);
    await this.service.remove(id);
  }
}
