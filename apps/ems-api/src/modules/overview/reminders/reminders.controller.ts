import { Controller, ForbiddenException, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { ReminderService } from './reminders.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

@Controller('overview/reminders')
export class ReminderController {
  constructor(private readonly service: ReminderService) {}

  // [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
  // Finding 4] Before this round, findAll()/findOne() returned every
  // employee's personal reminders unconditionally to any overview.read
  // holder -- unconditionally self-scoped (no elevated-role bypass needed).
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('overview.read')
  @Get()
  findAll(@CurrentUser() user: User) {
    return this.service.findAllForCreator(user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('overview.read')
  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`Reminder ${id} not found`);
    if (record.createdBy !== user.id) {
      throw new ForbiddenException('You can only view your own reminders');
    }
    return record;
  }
}
