import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';
import { LowStockAlertsService } from './low-stock-alerts.service';
import { CreateLowStockAlertRecipientDto } from './dto/create-recipient.dto';
import { UpdateLowStockAlertRecipientDto } from './dto/update-recipient.dto';
import { UpdateLowStockAlertSettingsDto } from './dto/update-settings.dto';
import { LowStockAlertLogsQueryDto } from './dto/logs-query.dto';

// claude_prompt.txt ("v235 -- Low-Stock Email Alerts Implementation",
// "§7 API Implementation"): every route gated by the new
// 'inventory.alerts.manage' permission (not automatically granted to any
// role by this task's own migration -- see
// 1796185000000-LowStockAlertsModule.ts).
//
// @UseGuards/@RequirePermission are repeated on EVERY method below,
// deliberately NOT hoisted to the class level: PermissionGuard.canActivate()
// reads the @RequirePermission metadata via
// `this.reflector.get(PERMISSION_KEY, context.getHandler())` -- handler-only,
// confirmed by reading permission.guard.ts directly -- not
// `getAllAndOverride` with a class-level fallback. A class-level decorator
// here would be silently ignored by the guard, leaving every route
// unprotected despite appearing gated. Matches the only convention this
// codebase actually uses (RequisitionsController, InventoryItemController,
// NotificationController all repeat both per method), confirmed empirically
// in low-stock-alerts-controller-guard.spec.ts, not merely asserted here.
@Controller('inventory/low-stock-alerts')
export class LowStockAlertsController {
  constructor(private readonly service: LowStockAlertsService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.alerts.manage')
  @Get('recipients')
  listRecipients() {
    return this.service.listRecipients();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.alerts.manage')
  @Post('recipients')
  createRecipient(@Body() dto: CreateLowStockAlertRecipientDto) {
    return this.service.createRecipient(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.alerts.manage')
  @Patch('recipients/:id')
  updateRecipient(@Param('id') id: string, @Body() dto: UpdateLowStockAlertRecipientDto) {
    return this.service.updateRecipient(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.alerts.manage')
  @Get('settings')
  getSettings() {
    return this.service.getSettings();
  }

  // claude_prompt.txt ("v235"): `updatedBy` is derived from the
  // authenticated caller (@CurrentUser()), not trusted from the request
  // body -- same established pattern leave.controller.ts's own
  // approve()/reject() already use for reviewedBy.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.alerts.manage')
  @Patch('settings')
  updateSettings(@Body() dto: UpdateLowStockAlertSettingsDto, @CurrentUser() user: User) {
    return this.service.updateSettings(dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.alerts.manage')
  @Get('items')
  listCurrentLowStockItems() {
    return this.service.getCurrentLowStockItems();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.alerts.manage')
  @Get('logs')
  listLogs(@Query() query: LowStockAlertLogsQueryDto) {
    return this.service.listLogs(query.page, query.limit);
  }

  // claude_prompt.txt ("v235", "Manual sending"): independent of
  // automatic scheduling; never modifies next_run_at or automatic
  // episode state -- see LowStockAlertsService.sendManual()'s own
  // comment. Returns the exact summary shape this task's own §7
  // "For manual sending, return a useful summary of" list asks for.
  //
  // claude_prompt.txt ("v235 -- Complete Verification, Error Correction &
  // Integration Testing", Phase 1/2): confirmed defect, found only by a
  // real HTTP request through the actual pipeline (direct controller-
  // method-call tests cannot see HTTP status codes at all) --
  // Nest's own @Post() default is 201 Created, correct for
  // createRecipient() (which really does create a resource) but wrong
  // here: this endpoint triggers an action and returns a summary, not a
  // newly created resource, and this task's own API documentation
  // (v235_api_documentation.md) already documents 200. @HttpCode(200)
  // added to match; see low-stock-alerts-http.integration.spec.ts for
  // the regression test.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.alerts.manage')
  @HttpCode(200)
  @Post('send')
  sendManual() {
    return this.service.sendManual();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.alerts.manage')
  @Get('status')
  getStatus() {
    return this.service.getStatus();
  }
}
