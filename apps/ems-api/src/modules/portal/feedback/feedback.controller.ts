import { Body, Controller, Get, NotFoundException, Param, Post, UseGuards } from '@nestjs/common';
import { ClientFeedbackService } from './feedback.service';
import { CreateClientFeedbackDto } from './dto/create-client-feedback.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

// No PATCH/DELETE -- append-only in practice (see entity comment).
@Controller('portal/feedback')
export class ClientFeedbackController {
  constructor(private readonly service: ClientFeedbackService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('portal.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('portal.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`ClientFeedback ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('portal.create')
  @Post()
  create(@Body() dto: CreateClientFeedbackDto) {
    return this.service.create(dto);
  }
}
