import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { KpiGoalService } from './kpi.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

@Controller('kpi')
export class KpiGoalController {
  constructor(private readonly service: KpiGoalService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('kpi.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('kpi.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`KpiGoal ${id} not found`);
    return record;
  }
}
