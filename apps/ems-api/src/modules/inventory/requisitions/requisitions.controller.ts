import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { RequisitionsService } from './requisitions.service';
import { CreateRequisitionDto } from './dto/create-requisition.dto';
import { UpdateRequisitionDto } from './dto/update-requisition.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';
import { RequisitionsQueryDto } from './dto/requisitions-query.dto';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: rewritten for the Round 1 design. No submit/issue/
// returnLine routes any more (see requisitions.service.ts). create/
// findAll/findOne reuse the pre-existing requisitions.create/.read
// permission codes, untouched by this round -- "Do not touch the
// permission checks that Round 3 already put on the other endpoints."
//
// claude_prompt.txt ("Round 4: Approval routes"): POST :id/approve and
// POST :id/reject were originally wired with JwtAuthGuard only, no
// PermissionGuard -- "who is allowed to approve is not decided yet."
//
// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirement 3.1 item 6: that decision is now made -- both routes gained
// PermissionGuard + @RequirePermission, same mechanism every other
// permission-gated route in this file already uses. `requisitions.approve`
// already existed (granted to Admin/Manager/Owner) but was never actually
// checked anywhere until now; `requisitions.reject` is new (migration
// 1796204000000-RequisitionRejectPermission), granted to the same three
// roles.
@Controller('inventory/requisitions')
export class RequisitionsController {
  constructor(private readonly service: RequisitionsService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.create')
  @Post()
  create(@Body() dto: CreateRequisitionDto, @CurrentUser() user: User) {
    return this.service.createRequisition(dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.read')
  @Get()
  findAll(@Query() query: RequisitionsQueryDto) {
    return this.service.findAll(query.workOrderId);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.read')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  // claude_prompt.txt ("v232 -- Inventory Requisition Expected Return
  // Date"): the only updatable field this task asks for, so this route
  // reuses requisitions.create (the permission a requisition's own
  // requester already holds) rather than introducing a brand new
  // requisitions.update permission code and its own role grants -- that
  // would be new permission infrastructure beyond this task's "do not
  // perform unrelated refactoring" / "do not expand the task beyond this
  // scope."
  //
  // claude_prompt.txt ("v232-R1 -- Requisition PATCH Authorization
  // Audit"): confirmed this route previously enforced no ownership check
  // at all -- the permission guard above only verifies the caller holds
  // requisitions.create, never whose requisition is being targeted.
  // claude_prompt.txt ("v232-R2 -- Fix Requisition PATCH Ownership
  // Authorization"): fixed by passing the authenticated caller through,
  // same @CurrentUser() convention create()/approve()/reject() already
  // use on this same controller, so the service can compare it against
  // the requisition's own requestedBy before mutating anything.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.create')
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateRequisitionDto, @CurrentUser() user: User) {
    return this.service.updateRequisition(id, dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.approve')
  @Post(':id/approve')
  approve(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.approveRequisition(id, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.reject')
  @Post(':id/reject')
  reject(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.rejectRequisition(id, user.id);
  }
}
