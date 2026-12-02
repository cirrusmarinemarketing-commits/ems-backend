import { Body, Controller, Get, HttpStatus, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../user-access/entities/user.entity';
import { PermissionsService } from '../auth/permissions.service';
import { AppAttendanceService } from './app-attendance.service';
import { SubmitAttendanceEventDto } from './dto/submit-attendance-event.dto';
import { ResolvePendingCheckoutDto } from './dto/resolve-pending-checkout.dto';
import { QueryMyScansDto } from './dto/query-my-scans.dto';

// claude_prompt.txt (v84 -- App Attendance Backend Implementation):
// a dedicated controller/module, not a new route on the existing
// (elevated, admin-only) DeviceScansController -- same established pattern
// DeviceScansModule itself already uses (DeviceScansController,
// DeviceUserMapController, AttendanceWindowsController: one controller per
// distinct concern, sharing one service). One unified submission endpoint,
// not separate check-in/check-out routes -- hr.device_scans has no
// clock_type/action column at all (confirmed across every round since
// v77), so there is nothing for two routes to mean differently.
@Controller('app-attendance')
export class AppAttendanceController {
  constructor(
    private readonly service: AppAttendanceService,
    private readonly permissionsService: PermissionsService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Post('events')
  async submitEvent(
    @Body() dto: SubmitAttendanceEventDto,
    @CurrentUser() user: User,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'attendance.create');
    const { event, replay } = await this.service.submitEvent(user.id, dto);
    // Fresh insertion -> 201 (Nest's own default for @Post()); idempotent
    // replay -> 200, set explicitly here since it differs from that
    // default (approved API contract, v80 §9 / v82 §3).
    res.status(replay ? HttpStatus.OK : HttpStatus.CREATED);
    return event;
  }

  @UseGuards(JwtAuthGuard)
  @Get('status')
  async getStatus(@CurrentUser() user: User) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'attendance.read');
    return this.service.getStatus(user.id);
  }

  // claude_prompt.txt (v140 -- Implement Self-Service My Scans API): same
  // guard/permission as `getStatus` above -- `attendance.read` is already
  // confirmed broadly granted for self-service use (see PROGRESS_LOG.md's
  // v139 investigation), unlike the elevated-only `device_scans.read`
  // DeviceScansController uses, which this endpoint deliberately does not
  // reuse. `user.id` (from the JWT via `@CurrentUser()`) is the only
  // identity ever passed to the service -- `QueryMyScansDto` has no
  // `employeeId`/`userId` field for a caller to supply in the first place.
  @UseGuards(JwtAuthGuard)
  @Get('my-scans')
  async getMyScans(@Query() query: QueryMyScansDto, @CurrentUser() user: User) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'attendance.read');
    return this.service.getMyScans(user.id, {
      from: query.from,
      to: query.to,
      page: query.page,
      limit: query.limit,
    });
  }

  // claude_prompt.txt (v111 -- Phase 2 Implementation: Backend Pending
  // Checkout Resolution): a dedicated route (v109/v110 decision #1), not
  // an added field on the existing `events` route, since this flow's
  // timestamp/lock/conflict handling genuinely differs from a normal
  // submission. Same guards/permission as `submitEvent` -- this also
  // inserts a new hr.device_scans row under the authenticated user's own
  // identity, the same create-shaped action `attendance.create` already
  // gates; no new permission string was introduced for it.
  @UseGuards(JwtAuthGuard)
  @Post('pending-checkout/resolve')
  async resolvePendingCheckout(
    @Body() dto: ResolvePendingCheckoutDto,
    @CurrentUser() user: User,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'attendance.create');
    const { event, replay } = await this.service.resolvePendingCheckout(user.id, dto);
    // Same 201-fresh/200-replay convention as submitEvent.
    res.status(replay ? HttpStatus.OK : HttpStatus.CREATED);
    return event;
  }
}
