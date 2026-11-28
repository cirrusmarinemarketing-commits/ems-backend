import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ReturnsService } from './returns.service';
import { CreateReturnDto } from './dto/create-return.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 1: same shape as RequisitionsController. Reuses
// requisitions.create/.read -- a return is the same actor-tier action as
// creating/reading a requisition (returning material against one's own
// requisition), not a new permission code; no new code was created.
// Untouched by Round 4 -- "Do not touch the permission checks that
// Round 3 already put on the other endpoints."
//
// claude_prompt.txt ("Round 4: Approval routes"): POST :id/approve and
// POST :id/reject are now wired, JwtAuthGuard only -- no permission
// check of any kind, same reasoning as RequisitionsController.
@Controller('inventory/returns')
export class ReturnsController {
  constructor(private readonly service: ReturnsService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.create')
  @Post()
  create(@Body() dto: CreateReturnDto, @CurrentUser() user: User) {
    return this.service.createReturn(dto, user.id);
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
    return this.service.approveReturn(id, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/reject')
  reject(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.rejectReturn(id, user.id);
  }
}
