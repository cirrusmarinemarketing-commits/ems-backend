import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

// No table persists HR Assistant output in database/schema.sql, and no AI
// gateway is wired up yet in this backend. This stub documents that rather
// than silently pretending the feature is implemented.
@Controller('hr-assistant')
export class HrAssistantController {
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('automation.read')
  @Get()
  status() {
    return {
      status: 'not_implemented',
      reason: 'No AI gateway configured and no persisted table exists for this feature yet.',
      embeddedIn: ['attendance', 'leave', 'payroll'],
    };
  }
}
