import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

// Rule configuration is real data (automation.workflow_rules, exposed via
// settings/workflow-rules). There is no execution-log table in
// database/schema.sql, so this stub documents where the real config lives
// instead of pretending run history is persisted.
@Controller('workflow-automator')
export class WorkflowAutomatorController {
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('automation.read')
  @Get()
  status() {
    return {
      status: 'not_implemented',
      reason: 'No execution-log table exists yet; rule configuration lives at /settings/workflow-rules.',
      configuredVia: '/api/v1/ems/settings/workflow-rules',
    };
  }
}
