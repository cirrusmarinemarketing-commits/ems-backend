import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { TaskService } from './tasks.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('projects/tasks')
export class TaskController {
  constructor(private readonly service: TaskService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('projects.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('projects.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`Task ${id} not found`);
    return record;
  }
}
