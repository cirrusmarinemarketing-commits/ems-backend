import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { SupplierQuoteLineService } from './supplier-quote-lines.service';
import { CreateSupplierQuoteLineDto } from './dto/create-supplier-quote-line.dto';
import { UpdateSupplierQuoteLineDto } from './dto/update-supplier-quote-line.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

@Controller('procurement/supplier-quote-lines')
export class SupplierQuoteLineController {
  constructor(private readonly service: SupplierQuoteLineService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`SupplierQuoteLine ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.create')
  @Post()
  create(@Body() dto: CreateSupplierQuoteLineDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.update')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateSupplierQuoteLineDto) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`SupplierQuoteLine ${id} not found`);
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`SupplierQuoteLine ${id} not found`);
    await this.service.remove(id);
  }
}
