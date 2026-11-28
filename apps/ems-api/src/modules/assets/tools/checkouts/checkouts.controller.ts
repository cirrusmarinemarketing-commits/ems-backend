import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { ToolCheckoutService } from './checkouts.service';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../../auth/guards/permission.guard';
import { RequirePermission } from '../../../auth/decorators/require-permission.decorator';

@Controller('assets/tools/checkouts')
export class ToolCheckoutController {
  constructor(private readonly service: ToolCheckoutService) {}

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
    if (!record) throw new NotFoundException(`ToolCheckout ${id} not found`);
    return record;
  }
}
