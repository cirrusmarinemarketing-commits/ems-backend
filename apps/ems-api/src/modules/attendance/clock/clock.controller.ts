import { Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ClockAttendanceService } from './clock.service';
import { CreateClockEventDto } from './dto/create-clock-event.dto';
import { QueryAttendanceDto, assertValidAttendanceQuery } from '../dto/query-attendance.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { PermissionsService } from '../../auth/permissions.service';
import { User } from '../../user-access/entities/user.entity';

const UUID_PARAM = ':id';

@Controller('attendance/clock')
export class ClockAttendanceController {
  constructor(
    private readonly service: ClockAttendanceService,
    private readonly permissionsService: PermissionsService,
  ) {}

  // [Fix check-in/check-out audit findings] Same `attendance.update`
  // elevated-view signal as AttendanceRecordController -- see that
  // controller's own top comment for the full reasoning (role confirmed
  // live via core.role_permissions).
  private async canSeeAllAttendance(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('attendance.update');
  }

  // [Fix check-in/check-out audit findings] `?employeeId=` used to be
  // trusted as-is with no ownership check -- a non-elevated caller could
  // read any OTHER employee's raw clock-event log just by naming their id
  // in the query string, confirmed as part of the same live leak the audit
  // found on the unscoped no-param case. Now: elevated callers may still
  // optionally filter to one employee (or omit it for everyone, unchanged
  // -- ManagerOverview.tsx's own use); a non-elevated caller is always
  // scoped to their own id, and any `employeeId` they pass is ignored
  // rather than trusted.
  //
  // claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
  // Filtering & Opt-in Pagination): `employeeId` semantics above are
  // entirely unchanged -- only `from`/`to`/`page`/`limit` are new, read
  // off the same shared `QueryAttendanceDto` `AttendanceRecordController`
  // uses. `assertValidAttendanceQuery` runs first, same reasoning as that
  // controller's own `findAll()`.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('attendance.read')
  @Get()
  async findAll(@Query() query: QueryAttendanceDto, @CurrentUser() user: User) {
    assertValidAttendanceQuery(query);
    const options = { from: query.from, to: query.to, page: query.page, limit: query.limit };
    if (await this.canSeeAllAttendance(user.id)) {
      return query.employeeId
        ? this.service.findForEmployee(query.employeeId, options)
        : this.service.findAll(options);
    }
    return this.service.findForEmployee(user.id, options);
  }

  // GET /attendance/clock/status?employeeId=... -- registered before the
  // UUID :id route. Wrapped in an object, not a bare nullable body -- see
  // WorkSessionController.findActive for why a plain `null` return breaks a
  // frontend's `res.json()`.
  //
  // claude_prompt.txt (v129 -- Fix Attendance Clock Status Authorization):
  // `employeeId` used to be trusted as-is with no ownership check -- the
  // exact same leak v128's audit found and fixed on findAll/findOne
  // (above/below), just never applied here too. Same `canSeeAllAttendance`
  // signal, same shape: an elevated caller may name any employeeId; a
  // non-elevated caller may only name their own id, or is rejected with
  // the same ForbiddenException findOne already uses for its own
  // cross-user case -- not a new error type or message convention.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('attendance.read')
  @Get('status')
  async status(@Query('employeeId') employeeId: string, @CurrentUser() user: User) {
    if (!employeeId) throw new NotFoundException('employeeId query param is required');
    if (employeeId !== user.id && !(await this.canSeeAllAttendance(user.id))) {
      throw new ForbiddenException('You can only view your own attendance status');
    }
    const lastEvent = await this.service.findLastEvent(employeeId);
    return { clockedIn: lastEvent?.clockType === 'clock_in', lastEvent };
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('attendance.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`ClockAttendance ${id} not found`);
    if (await this.canSeeAllAttendance(user.id)) return record;
    if (record.employeeId !== user.id) {
      throw new ForbiddenException('You can only view your own attendance records');
    }
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('attendance.create')
  @Post('check-in')
  async checkIn(@Body() dto: CreateClockEventDto, @CurrentUser() user: User) {
    return this.service.clockIn(user.id, user.id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('attendance.create')
  @Post('check-out')
  async checkOut(@Body() dto: CreateClockEventDto, @CurrentUser() user: User) {
    return this.service.clockOut(user.id, user.id, dto);
  }
}
