import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { TrainingRecordService } from './training.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

@Controller('training')
export class TrainingRecordController {
  constructor(private readonly service: TrainingRecordService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('training.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('training.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`TrainingRecord ${id} not found`);
    return record;
  }
}
