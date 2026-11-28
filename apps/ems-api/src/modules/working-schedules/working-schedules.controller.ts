import { Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Query, UseGuards } from '@nestjs/common';
import { WorkingScheduleService } from './working-schedules.service';
import { CreateWorkingScheduleDto } from './dto/create-working-schedule.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsService } from '../auth/permissions.service';
import { TeamMemberService } from '../team-members/team-members.service';
import { User } from '../user-access/entities/user.entity';

const UUID_PARAM = ':id';

// [Attendance-vs-schedule display + working-schedules scoping] Mirrors
// AttendanceRecordController.canSeeAllAttendance exactly -- same
// `attendance.update` signal (Owner/Admin/Manager, confirmed live in the
// prior audit), same "everyone" vs. "own hr.team_members.id only" shape.
// Closes the leak that same audit found and deliberately left unfixed:
// both GET routes here were gated only by `attendance.read` (held by every
// role) with zero row-level scoping -- any Staff/Accountant/Viewer account
// could already read every employee's full schedule history.
@Controller('working-schedules')
export class WorkingScheduleController {
  constructor(
    private readonly service: WorkingScheduleService,
    private readonly teamMemberService: TeamMemberService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private async canSeeAllSchedules(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('attendance.update');
  }

  // [Fix, this task] `?employeeId=` used to be trusted as-is with no
  // ownership check, same shape of leak Fix 1 already closed on
  // /attendance/clock. An elevated caller may still optionally filter to
  // one employee (or omit it for everyone); a non-elevated caller is
  // always scoped to their own id, and any `employeeId` they pass is
  // ignored rather than trusted.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('attendance.read')
  @Get()
  async findAll(@Query('employeeId') employeeId: string | undefined, @CurrentUser() user: User) {
    if (await this.canSeeAllSchedules(user.id)) return this.service.findAll(employeeId);
    const me = await this.teamMemberService.findByUserId(user.id);
    if (!me) return [];
    return this.service.findAll(me.id);
  }

  // GET /working-schedules/current?employeeId=...&asOfDate=YYYY-MM-DD --
  // registered before the UUID :id route. Wrapped in an object, not a bare
  // nullable body -- see WorkSessionController.findActive for why a plain
  // `null` return breaks a frontend's `res.json()`.
  // [Fix, this task] employeeId is now optional in the query itself --
  // a non-elevated caller omits it (or names anyone) and always gets their
  // own; an elevated caller must still name one (this route resolves a
  // single employee's current schedule, there is no "everyone's current
  // schedule in one call" shape here -- see Part 3's own batch decision
  // for that).
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('attendance.read')
  @Get('current')
  async findCurrent(@Query('employeeId') employeeId: string | undefined, @Query('asOfDate') asOfDate: string | undefined, @CurrentUser() user: User) {
    const canSeeAll = await this.canSeeAllSchedules(user.id);
    let targetEmployeeId: string;
    if (canSeeAll) {
      if (!employeeId) throw new NotFoundException('employeeId query param is required');
      targetEmployeeId = employeeId;
    } else {
      const me = await this.teamMemberService.findByUserId(user.id);
      if (!me) throw new ForbiddenException('No employee profile is linked to this user');
      targetEmployeeId = me.id;
    }
    const current = await this.service.findAsOf(targetEmployeeId, asOfDate);
    return { current };
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('attendance.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`WorkingSchedule ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('attendance.create')
  @Post()
  create(@Body() dto: CreateWorkingScheduleDto) {
    return this.service.create(dto);
  }
}
