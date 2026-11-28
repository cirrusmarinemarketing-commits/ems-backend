import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { RequisitionsService } from './requisitions.service';
import { CreateRequisitionDto } from './dto/create-requisition.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: rewritten for the Round 1 design. No submit/issue/
// returnLine routes any more (see requisitions.service.ts). create/
// findAll/findOne reuse the pre-existing requisitions.create/.read
// permission codes, untouched by this round -- "Do not touch the
// permission checks that Round 3 already put on the other endpoints."
//
// claude_prompt.txt ("Round 4: Approval routes"): POST :id/approve and
// POST :id/reject are now wired. "Who is allowed to approve is not
// decided... the approval routes are protected only by the app's
// existing authentication (a valid logged-in user), with no permission
// check of any kind" -- JwtAuthGuard only, deliberately no PermissionGuard
// and no @RequirePermission on these two routes specifically.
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
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.read')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/approve')
  approve(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.approveRequisition(id, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/reject')
  reject(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.rejectRequisition(id, user.id);
  }
}
