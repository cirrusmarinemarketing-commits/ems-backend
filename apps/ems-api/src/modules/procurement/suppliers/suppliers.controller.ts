import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { SupplierService } from './suppliers.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

@Controller('procurement/suppliers')
export class SupplierController {
  constructor(private readonly service: SupplierService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.read')
  @Get()
  findAll(@Query('search') search?: string, @Query('status') status?: string) {
    return this.service.findAll(search, status);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`Supplier ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.create')
  @Post()
  create(@Body() dto: CreateSupplierDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.update')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateSupplierDto) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`Supplier ${id} not found`);
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`Supplier ${id} not found`);
    await this.service.remove(id);
  }
}
