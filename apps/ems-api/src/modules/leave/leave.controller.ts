import { Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Query, UseGuards } from '@nestjs/common';
import { LeaveRequestService } from './leave.service';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { ApproveLeaveRequestDto, RejectLeaveRequestDto } from './dto/review-leave-request.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsService } from '../auth/permissions.service';
import { User } from '../user-access/entities/user.entity';

const UUID_PARAM = ':id';

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 4] `leave.read`/`leave.create` are tagged domain 'shared'
// (migration 1788507000000) precisely because every self-service
// employee is expected to hold them for their OWN leave -- but findAll/
// findOne/create/approve/reject here had NO ownership check at all
// before this round: any `leave.read` holder (effectively everyone)
// could list or fetch ANY employee's leave requests, including the free-
// text `reason` field (confirmed in an earlier round to contain real
// medical-leave content for a real employee); `create` accepted a
// client-supplied `employeeId`+`createdBy` with no verification,
// letting any caller file a leave request AS another employee;
// `approve`/`reject` accepted a client-supplied `reviewedBy`, the same
// actor-trust gap already fixed elsewhere in this codebase (see
// payroll.controller.ts's own "[Actor-trust fix]" comment). All fixed
// below by reusing the existing `leave.approve` permission (domain
// 'office', already the natural "I review others' leave" tier) as the
// elevated check, and by deriving every identity/audit field from
// `@CurrentUser()` instead of the request body.
@Controller('leave')
export class LeaveRequestController {
  constructor(
    private readonly service: LeaveRequestService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private async canViewAllLeave(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('leave.approve');
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.read')
  @Get()
  async findAll(
    @CurrentUser() user: User,
    @Query('employeeId') employeeId?: string,
    @Query('status') status?: string,
  ) {
    const canViewAll = await this.canViewAllLeave(user.id);
    const scopedEmployeeId = canViewAll ? employeeId : user.id;
    return this.service.findAll({ employeeId: scopedEmployeeId, status });
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`LeaveRequest ${id} not found`);
    if (record.employeeId !== user.id && !(await this.canViewAllLeave(user.id))) {
      throw new ForbiddenException('You can only view your own leave requests');
    }
    return record;
  }

  // [v224, Finding 4] employeeId/createdBy are no longer trusted from the
  // request body for a self-service caller -- both are the authenticated
  // user's own id regardless of what, if anything, the body supplied. An
  // elevated caller (leave.approve, e.g. HR filing on an employee's
  // behalf) may still name a different employeeId; createdBy is always
  // the real authenticated submitter, elevated or not.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.create')
  @Post()
  async create(@Body() dto: CreateLeaveRequestDto, @CurrentUser() user: User) {
    const canActOnBehalf = await this.canViewAllLeave(user.id);
    return this.service.create({
      ...dto,
      employeeId: canActOnBehalf && dto.employeeId ? dto.employeeId : user.id,
      createdBy: user.id,
    });
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.approve')
  @Post(`${UUID_PARAM}/approve`)
  approve(@Param('id') id: string, @Body() dto: ApproveLeaveRequestDto, @CurrentUser() user: User) {
    return this.service.approve(id, { ...dto, reviewedBy: user.id });
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.approve')
  @Post(`${UUID_PARAM}/reject`)
  reject(@Param('id') id: string, @Body() dto: RejectLeaveRequestDto, @CurrentUser() user: User) {
    return this.service.reject(id, { ...dto, reviewedBy: user.id });
  }
}
