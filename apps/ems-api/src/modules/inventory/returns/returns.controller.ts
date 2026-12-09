import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ReturnsService } from './returns.service';
import { CreateReturnDto } from './dto/create-return.dto';
import { UpdateReturnDto } from './dto/update-return.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';
import { ReturnsQueryDto } from './dto/returns-query.dto';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 1: same shape as RequisitionsController.
// Untouched by Round 4 -- "Do not touch the permission checks that
// Round 3 already put on the other endpoints."
//
// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: Return Workflow
// Implementation"), Section 4: `create()` no longer gates on a fixed
// permission here -- authorization is "the Requisition owner OR a user
// holding returns.create," which is not expressible as one static
// controller decorator (the owner branch needs no permission code at
// all, by this task's own design). ReturnsService.createReturn() enforces
// the full owner-or-delegate decision itself (via PermissionsService),
// so this route only requires an authenticated caller. `approve`/`reject`
// now require the dedicated `returns.approve` permission this task asks
// for -- previously JWT-only with no permission check at all (the audit's
// own flagged gap). This is an intentional, task-required breaking
// change: a caller who could approve/reject before this round but does
// not hold returns.approve can no longer do so.
@Controller('inventory/returns')
export class ReturnsController {
  constructor(private readonly service: ReturnsService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@Body() dto: CreateReturnDto, @CurrentUser() user: User) {
    return this.service.createReturn(dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.read')
  @Get()
  findAll(@Query() query: ReturnsQueryDto) {
    return this.service.findAll(query.workOrderId);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.read')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('returns.approve')
  @Post(':id/approve')
  approve(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.approveReturn(id, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('returns.approve')
  @Post(':id/reject')
  reject(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.rejectReturn(id, user.id);
  }

  // claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2 Finalization &
  // Integration"), Section 2: JWT-only, same shape as `create()` above --
  // "only the creator may edit/cancel their own pending Return" is not
  // expressible as a static @RequirePermission decorator (it depends on
  // which Return this is, not a role), so ReturnsService.editReturn()/
  // .cancelReturn() enforce the actor-matches-returnedBy check themselves.
  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  edit(@Param('id') id: string, @Body() dto: UpdateReturnDto, @CurrentUser() user: User) {
    return this.service.editReturn(id, dto, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/cancel')
  cancel(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.cancelReturn(id, user.id);
  }
}
