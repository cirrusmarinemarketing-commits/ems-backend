import { Controller, ForbiddenException, Get, NotFoundException, Param, Patch, UseGuards } from '@nestjs/common';
import { NotificationService } from './notifications.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

@Controller('overview/notifications')
export class NotificationController {
  constructor(private readonly service: NotificationService) {}

  // [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
  // Finding 4] Before this round, findAll()/findOne() returned every
  // employee's notifications unconditionally to any overview.read holder --
  // a private per-recipient inbox with no legitimate cross-employee read
  // case, unconditionally self-scoped (no elevated-role bypass needed).
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('overview.read')
  @Get()
  findAll(@CurrentUser() user: User) {
    return this.service.findAllForRecipient(user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('overview.read')
  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`Notification ${id} not found`);
    if (record.userId !== user.id) {
      throw new ForbiddenException('You can only view your own notifications');
    }
    return record;
  }

  // claude_prompt.txt ("v234 -- Implement Notification Read API"):
  // reuses overview.read -- this domain has no separate write
  // permission at all (every sibling controller under overview/ --
  // activity-feed, calendar, dashboard, reminders -- gates everything on
  // overview.read too), so introducing a new permission code here would
  // be unrelated infrastructure beyond this task's own scope. Ownership
  // is enforced in NotificationService.markAllAsRead()/markAsRead(), not
  // only here.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('overview.read')
  @Patch('read-all')
  markAllAsRead(@CurrentUser() user: User) {
    return this.service.markAllAsRead(user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('overview.read')
  @Patch(':id/read')
  markAsRead(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.markAsRead(id, user.id);
  }
}
