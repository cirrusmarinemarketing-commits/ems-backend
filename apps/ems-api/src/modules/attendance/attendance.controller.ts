import { Controller, ForbiddenException, Get, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';
import { AttendanceRecordService } from './attendance.service';
import { QueryAttendanceDto, assertValidAttendanceQuery } from './dto/query-attendance.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsService } from '../auth/permissions.service';
import { User } from '../user-access/entities/user.entity';

@Controller('attendance')
export class AttendanceRecordController {
  constructor(
    private readonly service: AttendanceRecordService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private async canSeeAllAttendance(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('attendance.update');
  }

  // claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
  // Filtering & Opt-in Pagination): `employeeId` is a genuinely new
  // parameter for this endpoint (it had none before this round) --
  // reuses the exact same ownership pattern `ClockAttendanceController.findAll()`
  // already established: an elevated caller's `employeeId` is honored
  // as-is (or omitted entirely for "all employees", unchanged); a
  // non-elevated caller's `employeeId`, if any, is never read at all --
  // `user.id` is forced instead, the same way it always was. `assertValidAttendanceQuery`
  // runs first, before any permission-codes lookup or query, so a
  // malformed request (e.g. `page` without `limit`) is rejected with 400
  // without the extra DB round trip.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('attendance.read')
  @Get()
  async findAll(@Query() query: QueryAttendanceDto, @CurrentUser() user: User) {
    assertValidAttendanceQuery(query);
    const options = { from: query.from, to: query.to, page: query.page, limit: query.limit };
    if (await this.canSeeAllAttendance(user.id)) {
      return this.service.findAll(query.employeeId, options);
    }
    return this.service.findAll(user.id, options);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('attendance.read')
  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`AttendanceRecord ${id} not found`);
    if (await this.canSeeAllAttendance(user.id)) return record;
    if (record.employeeId !== user.id) {
      throw new ForbiddenException('You can only view your own attendance records');
    }
    return record;
  }
}
