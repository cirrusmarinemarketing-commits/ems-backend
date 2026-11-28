import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { CertificationService } from './certifications.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('training/certifications')
export class CertificationController {
  constructor(private readonly service: CertificationService) {}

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
    if (!record) throw new NotFoundException(`Certification ${id} not found`);
    return record;
  }
}
