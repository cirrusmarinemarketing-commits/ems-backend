import { Body, Controller, Get, NotFoundException, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CompensationService } from './compensation.service';
import { Compensation } from './entities/compensation.entity';
import { CreateCompensationDto } from './dto/create-compensation.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsService } from '../auth/permissions.service';
import { User } from '../user-access/entities/user.entity';

const UUID_PARAM = ':id';

@Controller('compensation')
export class CompensationController {
  constructor(
    private readonly service: CompensationService,
    private readonly permissionsService: PermissionsService,
  ) {}

  // [Employee Salary Data Migration, Backend API and Authorization,
  // claude_prompt.txt] Changed from `payroll.read` to the new, narrower
  // `compensation.read` -- the live system was confirmed to also grant
  // `payroll.read` to the Technician role (for whatever other payroll.*
  // feature relies on it), which would otherwise let a Technician list
  // every employee's compensation history via this unscoped route. See
  // migration 1788547000000's own comment for the full evidence.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('compensation.read')
  @Get()
  findAll(@Query('employeeId') employeeId?: string) {
    return this.service.findAll(employeeId);
  }

  // GET /compensation/current?employeeId=...&asOfDate=YYYY-MM-DD -- resolves
  // the salary that was/is effective as of that date. Registered before the
  // UUID :id route. Wrapped in an object, not a bare nullable body -- see
  // WorkSessionController.findActive for why a plain `null` return breaks a
  // frontend's `res.json()`.
  @UseGuards(JwtAuthGuard)
  @Get('current')
  async findCurrent(
    @Query('employeeId') employeeId: string,
    @Query('asOfDate') asOfDate?: string,
    @CurrentUser() user?: User,
  ): Promise<{ current: Compensation | null }> {
    if (!employeeId) throw new NotFoundException('employeeId query param is required');
    // [Employee Salary Data Migration, claude_prompt.txt] "Do not trust a
    // client-supplied employeeId for own-salary requests. An employee
    // must never be able to retrieve another employee's salary by
    // modifying request parameters." The supplied employeeId is only
    // ever honored as-is when it equals the caller's own id (the
    // self-service case Flutter always uses); any mismatch is rejected
    // outright unless the caller holds the elevated `compensation.read`
    // permission -- there is no path where a client-supplied employeeId
    // for someone else is trusted without that check. Was `payroll.read`
    // before this round; changed to the new, narrower `compensation.read`
    // -- see migration 1788547000000's own comment for why.
    if (!user) throw new NotFoundException('Authenticated user is required');
    if (employeeId.toLowerCase() !== user.id.toLowerCase()) {
      await this.permissionsService.assertPermission(user.id, 'compensation.read');
    }
    const current = await this.service.findAsOf(employeeId, asOfDate);
    return { current };
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('compensation.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`Compensation ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('compensation.create')
  @Post()
  create(@Body() dto: CreateCompensationDto) {
    return this.service.create(dto);
  }
}
