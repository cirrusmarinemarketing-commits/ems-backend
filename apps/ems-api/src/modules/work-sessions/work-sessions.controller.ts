import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { WorkSessionService } from './work-sessions.service';
import { WorkSession } from './entities/work-session.entity';
import { CheckInDto } from './dto/check-in.dto';
import { CheckOutDto } from './dto/check-out.dto';
import { ConfirmJobStatusDto } from './dto/confirm-job-status.dto';
import { UpdateWorkSessionDto } from './dto/update-work-session.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsService } from '../auth/permissions.service';
import { WorkAssignmentService } from '../work-assignments/work-assignments.service';
import { User } from '../user-access/entities/user.entity';

const UUID_PARAM = ':id';

// [Phase 1 — Authorization Hardening] Work Sessions has no permission module
// of its own (confirmed -- no work_sessions.* rows exist). Reuses
// `work_orders.*` instead: sessions are Work-Order-operational data (the
// same "shared workspace" category as Job Parts/Stock Activity), and every
// session's GPS/selfie evidence is sensitive enough to warrant the same
// scoping discipline as work-orders.controller.ts, not a looser one.
// `work_orders.read` gates viewing; `work_orders.update` (Owner/Admin/
// Manager) is the "sees every session, not just assigned/own ones" override,
// same convention as everywhere else. Check-in/check-out/start/cancel are
// deliberately NOT gated on a permission at all (JwtAuthGuard only) -- these
// are self-service actions (a technician recording their OWN work), enforced
// instead by verifying the session's userId matches the caller's own
// core.users.id (or the caller holds the override). [Work Sessions Identity
// Refactoring, claude_prompt.txt] userId resolves directly to core.users.id
// -- no separate TeamMember identity.
@Controller('work-sessions')
export class WorkSessionController {
  constructor(
    private readonly service: WorkSessionService,
    private readonly workAssignmentService: WorkAssignmentService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private async canSeeAllSessions(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('work_orders.update');
  }

  private async assignedWorkOrderIds(userId: string): Promise<string[]> {
    const assignments = await this.workAssignmentService.findAll({ userId });
    return assignments.filter((a) => a.workOrderId).map((a) => a.workOrderId as string);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(
    @CurrentUser() user: User,
    @Query('userId') userId?: string,
    @Query('status') status?: string,
    @Query('projectId') projectId?: string,
    @Query('workOrderId') workOrderId?: string,
    @Query('scheduledJobId') scheduledJobId?: string,
    @Query('taskId') taskId?: string,
  ) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'work_orders.read');
    if (await this.canSeeAllSessions(user.id)) {
      return this.service.findAll({ userId, status, projectId, workOrderId, scheduledJobId, taskId });
    }
    // Shared Work Order data: every technician assigned to a Work Order
    // may see every session logged against it, not only their own --
    // exactly the "same operational context" principle this redesign is
    // built around, not a regression from it.
    if (workOrderId) {
      const ids = await this.assignedWorkOrderIds(user.id);
      if (!ids.includes(workOrderId)) {
        throw new ForbiddenException('You can only view Work Sessions for Work Orders assigned to you');
      }
      return this.service.findAll({ userId, status, workOrderId, scheduledJobId, taskId });
    }
    if (userId && userId === user.id) {
      return this.service.findAll({ userId, status, projectId, scheduledJobId, taskId });
    }
    // No usable scope (no workOrderId, and no userId matching the
    // caller themselves) -- default to the caller's own sessions only,
    // never every session company-wide.
    return this.service.findAll({ userId: user.id, status });
  }

  // GET /work-sessions/active?userId=... -- the "am I currently
  // checked in, and where" query the frontend's Active Work Session widget
  // polls. Must be registered before the UUID :id route. Wrapped in an
  // object (not a bare nullable body) because Nest/Express sends a
  // zero-length body -- not the literal text "null" -- for a controller
  // returning null, which breaks a frontend's `res.json()`.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.read')
  @Get('active')
  // activeSessions = every open session; activeSession (latest check-in) is
  // kept for clients that still read a single session.
  async findActive(
    @CurrentUser() user: User,
    @Query('userId') userId: string,
  ): Promise<{ activeSession: WorkSession | null; activeSessions: WorkSession[] }> {
    if (!userId) throw new NotFoundException('userId query param is required');
    if (!(await this.canSeeAllSessions(user.id)) && userId !== user.id) {
      throw new ForbiddenException('You can only check your own active Work Session');
    }
    const activeSessions = await this.service.findActive(userId);
    return { activeSession: activeSessions[0] ?? null, activeSessions };
  }

  // [Attendance/technician-report flow redesign, Part 3] GET /work-sessions/
  // pending-reports?userId=... -- "for the CURRENT technician" by
  // default (defaults to the caller's own id, same as
  // findActive above); an elevated caller (canSeeAllSessions) may pass a
  // different userId to check on someone else's, same override
  // pattern as every other route here. Registered ahead of the UUID :id
  // route, same reasoning as 'active' above.
  // GET /work-sessions/today?userId=... -- the caller's sessions checked in
  // today (Bangkok day). userId defaults to the caller; another user's id
  // needs the work_orders.update override. Registered ahead of the :id route.
  @UseGuards(JwtAuthGuard)
  @Get('today')
  async findToday(@CurrentUser() user: User, @Query('userId') userId?: string) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'work_orders.read');
    if (userId && userId !== user.id && !(await this.canSeeAllSessions(user.id))) {
      throw new ForbiddenException("You can only view your own today's Work Sessions");
    }
    return this.service.findToday(userId || user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('pending-reports')
  async findPendingReports(@CurrentUser() user: User, @Query('userId') userId?: string) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'work_orders.read');
    let targetUserId = userId;
    if (!(await this.canSeeAllSessions(user.id))) {
      if (userId && userId !== user.id) {
        throw new ForbiddenException('You can only view your own pending reports');
      }
      targetUserId = user.id;
    } else if (!targetUserId) {
      targetUserId = user.id;
    }
    return this.service.findPendingReports(targetUserId);
  }

  @UseGuards(JwtAuthGuard)
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'work_orders.read');
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`WorkSession ${id} not found`);
    if (!(await this.canSeeAllSessions(user.id))) {
      const isOwn = record.userId === user.id;
      const isAssignedWorkOrder = !!record.workOrderId && (await this.assignedWorkOrderIds(user.id)).includes(record.workOrderId);
      if (!isOwn && !isAssignedWorkOrder) {
        throw new ForbiddenException('You can only view your own Work Sessions or ones for a Work Order assigned to you');
      }
    }
    return record;
  }

  // Self-service: authentication only, no @RequirePermission -- a
  // technician checks themselves in. The identity is the authenticated
  // JWT user (user.id, core.users.id) by default; dto.userId is optional
  // and used only by a caller holding the work_orders.update override (an
  // Admin/Manager checking someone else in on their behalf). [Work
  // Sessions Identity Refactoring, claude_prompt.txt] "Do not require the
  // client to submit the identity of the person checking in."
  @UseGuards(JwtAuthGuard)
  @Post('check-in')
  async checkIn(@Body() dto: CheckInDto, @CurrentUser() user: User) {
    if (dto.userId && dto.userId !== user.id && !(await this.canSeeAllSessions(user.id))) {
      throw new ForbiddenException('You can only check yourself in');
    }
    const targetUserId = dto.userId ?? user.id;
    // [Flutter Technician/Admin compatibility] Work Order check-in
    // specifically accepts the same Technician/Admin role pair as the app;
    // it does not broaden the existing role-based gate to other accounts.
    // This is the one target type v92's auto-assignment applies to, and the
    // one case v93's audit named. Project/Scheduled Job/Task check-in stay
    // open to any authenticated Staff account: no earlier round ever
    // scoped those to technicians, and Part 3's office-employee reporting
    // flow (filed directly against a Project/Task assignment, no session
    // at all) doesn't even use this endpoint -- but if a future round adds
    // a real Project-check-in flow for office work, this is deliberately
    // narrow enough not to block it.
    if (dto.workOrderId) {
      await this.permissionsService.assertIsTechnicianOrAdmin(user.id, 'check in to a Work Order');
      // Admin is a system account, not a technician: it may check a technician in, but the person
      // checked in to a Work Order must hold the Technician role.
      if (!(await this.permissionsService.isTechnician(targetUserId))) {
        throw new ForbiddenException('Only a Technician can be checked in to a Work Order');
      }
    }
    return this.service.checkIn(dto, targetUserId, user.id);
  }

  private async assertOwnSessionOrOverride(id: string, user: User): Promise<void> {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`WorkSession ${id} not found`);
    if (await this.canSeeAllSessions(user.id)) return;
    if (record.userId !== user.id) {
      throw new ForbiddenException('You can only act on your own Work Session');
    }
  }

  @UseGuards(JwtAuthGuard)
  @Post(`${UUID_PARAM}/check-out`)
  async checkOut(@Param('id') id: string, @Body() dto: CheckOutDto, @CurrentUser() user: User) {
    await this.assertOwnSessionOrOverride(id, user);
    return this.service.checkOut(id, dto);
  }

  // [§35] "Record when the technician starts the job. Allow recording
  // immediately or later." -- the "later" path; "immediately" is
  // CheckInDto.startNow instead.
  @UseGuards(JwtAuthGuard)
  @Post(`${UUID_PARAM}/start`)
  async startJob(@Param('id') id: string, @CurrentUser() user: User) {
    await this.assertOwnSessionOrOverride(id, user);
    return this.service.startJob(id);
  }

  // [Technician two-layer check-in flow audit/fix] Self-service, same
  // ownership rule as check-out/start/cancel above -- no request body
  // (times come from the server clock, §7).
  @UseGuards(JwtAuthGuard)
  @Post(`${UUID_PARAM}/break`)
  async startBreak(@Param('id') id: string, @CurrentUser() user: User) {
    await this.assertOwnSessionOrOverride(id, user);
    return this.service.startBreak(id, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(`${UUID_PARAM}/resume`)
  async resume(@Param('id') id: string, @CurrentUser() user: User) {
    await this.assertOwnSessionOrOverride(id, user);
    return this.service.resumeFromBreak(id, user.id);
  }

  // [Technician two-layer check-in flow audit/fix] Separate step after
  // check-out -- see ConfirmJobStatusDto / WorkSessionService.confirmJobStatus.
  @UseGuards(JwtAuthGuard)
  @Post(`${UUID_PARAM}/confirm-job-status`)
  async confirmJobStatus(@Param('id') id: string, @Body() dto: ConfirmJobStatusDto, @CurrentUser() user: User) {
    await this.assertOwnSessionOrOverride(id, user);
    return this.service.confirmJobStatus(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post(`${UUID_PARAM}/cancel`)
  async cancel(@Param('id') id: string, @CurrentUser() user: User) {
    await this.assertOwnSessionOrOverride(id, user);
    return this.service.cancel(id);
  }

  // Elevated only -- an administrative correction to a historical record,
  // not a self-service action.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.update')
  @Patch(UUID_PARAM)
  update(@Param('id') id: string, @Body() dto: UpdateWorkSessionDto) {
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.update')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    await this.service.remove(id);
  }
}
