import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { PettyCashEntryService } from './petty-cash.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('finance/petty-cash')
export class PettyCashEntryController {
  constructor(private readonly service: PettyCashEntryService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('finance.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('finance.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`PettyCashEntry ${id} not found`);
    return record;
  }
}
