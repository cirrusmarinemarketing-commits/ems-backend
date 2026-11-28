import { Body, Controller, Get, NotFoundException, Param, Post, Query, UseGuards } from '@nestjs/common';
import { LeaveRequestService } from './leave.service';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { ApproveLeaveRequestDto, RejectLeaveRequestDto } from './dto/review-leave-request.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

@Controller('leave')
export class LeaveRequestController {
  constructor(private readonly service: LeaveRequestService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.read')
  @Get()
  findAll(@Query('employeeId') employeeId?: string, @Query('status') status?: string) {
    return this.service.findAll({ employeeId, status });
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`LeaveRequest ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.create')
  @Post()
  create(@Body() dto: CreateLeaveRequestDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.approve')
  @Post(`${UUID_PARAM}/approve`)
  approve(@Param('id') id: string, @Body() dto: ApproveLeaveRequestDto) {
    return this.service.approve(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.approve')
  @Post(`${UUID_PARAM}/reject`)
  reject(@Param('id') id: string, @Body() dto: RejectLeaveRequestDto) {
    return this.service.reject(id, dto);
  }
}
