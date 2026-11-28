import { Body, Controller, Get, NotFoundException, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CompensationService } from './compensation.service';
import { Compensation } from './entities/compensation.entity';
import { CreateCompensationDto } from './dto/create-compensation.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

@Controller('compensation')
export class CompensationController {
  constructor(private readonly service: CompensationService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get()
  findAll(@Query('employeeId') employeeId?: string) {
    return this.service.findAll(employeeId);
  }

  // GET /compensation/current?employeeId=...&asOfDate=YYYY-MM-DD -- resolves
  // the salary that was/is effective as of that date. Registered before the
  // UUID :id route. Wrapped in an object, not a bare nullable body -- see
  // WorkSessionController.findActive for why a plain `null` return breaks a
  // frontend's `res.json()`.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get('current')
  async findCurrent(
    @Query('employeeId') employeeId: string,
    @Query('asOfDate') asOfDate?: string,
  ): Promise<{ current: Compensation | null }> {
    if (!employeeId) throw new NotFoundException('employeeId query param is required');
    const current = await this.service.findAsOf(employeeId, asOfDate);
    return { current };
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`Compensation ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.create')
  @Post()
  create(@Body() dto: CreateCompensationDto) {
    return this.service.create(dto);
  }
}
