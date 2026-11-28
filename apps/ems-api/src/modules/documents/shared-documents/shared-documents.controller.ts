import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { SharedDocumentService } from './shared-documents.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('documents/shared-documents')
export class SharedDocumentController {
  constructor(private readonly service: SharedDocumentService) {}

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
    if (!record) throw new NotFoundException(`SharedDocument ${id} not found`);
    return record;
  }
}
