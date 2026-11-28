import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { ContractService } from './contracts.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('documents/contracts')
export class ContractController {
  constructor(private readonly service: ContractService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('documents.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('documents.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`Contract ${id} not found`);
    return record;
  }
}
