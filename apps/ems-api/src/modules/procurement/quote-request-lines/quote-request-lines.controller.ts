import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { QuoteRequestLineService } from './quote-request-lines.service';
import { CreateQuoteRequestLineDto } from './dto/create-quote-request-line.dto';
import { UpdateQuoteRequestLineDto } from './dto/update-quote-request-line.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

@Controller('procurement/quote-request-lines')
export class QuoteRequestLineController {
  constructor(private readonly service: QuoteRequestLineService) {}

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
    if (!record) throw new NotFoundException(`QuoteRequestLine ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.create')
  @Post()
  create(@Body() dto: CreateQuoteRequestLineDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.update')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateQuoteRequestLineDto) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`QuoteRequestLine ${id} not found`);
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`QuoteRequestLine ${id} not found`);
    await this.service.remove(id);
  }
}
