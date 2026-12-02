import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { WorkOrderService } from './work-orders.service';
import { CreateWorkOrderDto } from './dto/create-work-order.dto';
import { UpdateWorkOrderDto } from './dto/update-work-order.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsService } from '../auth/permissions.service';
import { TeamMemberService } from '../team-members/team-members.service';
import { WorkAssignmentService } from '../work-assignments/work-assignments.service';
import { User } from '../user-access/entities/user.entity';

const UUID_PARAM = ':id';

// [Work Order visibility fix] Every route here now requires a real
// authenticated caller (JwtAuthGuard) and the matching core.permissions
// grant (PermissionGuard + @RequirePermission), reusing the exact same
// mechanism §38/§40 already built for user-access/technician-reports -- no
// second authorization system. `work_orders.update` is the one signal this
// controller uses to distinguish "sees every Work Order" (Owner/Admin/
// Manager already hold it in the seeded RBAC graph) from "sees only their
// own assigned Work Orders" (Staff holds create+read only): whoever has
// update sees/lists everything; whoever doesn't is scoped to the Work
// Orders named by their own hr.work_assignments rows (the SAME assignment
// relationship /my-work already reads from -- no new assignment model
// introduced), via TeamMemberService.findByUserId() + WorkAssignmentService.
@Controller('work-orders')
export class WorkOrderController {
  constructor(
    private readonly service: WorkOrderService,
    private readonly teamMemberService: TeamMemberService,
    private readonly workAssignmentService: WorkAssignmentService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private async canSeeAllWorkOrders(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('work_orders.update');
  }

  // The set of Work Order ids the caller is personally assigned to, via
  // hr.work_assignments.work_order_id -- not hr.work_assignments rows that
  // point at a Project/Scheduled Job/Task instead (assignedTo a Project
  // doesn't imply visibility into every Work Order under it; the caller
  // must be assigned to the Work Order itself).
  private async assignedWorkOrderIds(userId: string): Promise<string[]> {
    const me = await this.teamMemberService.findByUserId(userId);
    if (!me) return [];
    const assignments = await this.workAssignmentService.findAll({ teamMemberId: me.id });
    return assignments.filter((a) => a.workOrderId).map((a) => a.workOrderId as string);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(@CurrentUser() user: User) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'work_orders.read');
    if (await this.canSeeAllWorkOrders(user.id)) return this.service.findAll();
    const ids = await this.assignedWorkOrderIds(user.id);
    // No assigned Work Orders -- nothing is "theirs", so they see nothing,
    // never every Work Order by default.
    return this.service.findByIds(ids);
  }

  @UseGuards(JwtAuthGuard)
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'work_orders.read');
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`WorkOrder ${id} not found`);
    if (await this.canSeeAllWorkOrders(user.id)) return record;
    const ids = await this.assignedWorkOrderIds(user.id);
    if (!ids.includes(id)) {
      throw new ForbiddenException('You can only view Work Orders assigned to you');
    }
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.create')
  @Post()
  async create(@Body() dto: CreateWorkOrderDto, @CurrentUser() user: User) {
    const created = await this.service.create(dto);
    const teamMemberIds = await this.resolveDesiredTechnicianIds(dto.technicianIds, created.assignedTo, user.id);
    if (teamMemberIds.length === 0) return created;
    await this.service.syncTechnicians(created.id, teamMemberIds, user.id);
    return this.service.findOne(created.id);
  }

  // [Multi-technician assignment / Work Order visibility fix -- create]
  // Merges every source of "who should be assigned to this brand-new Work
  // Order" into one set of hr.team_members ids, all reconciled through the
  // exact same hr.work_assignments mechanism findAll()/findOne() already
  // read visibility from -- no second assignment/visibility system:
  //  (a) `technicianIds` from the new multi-select UI (requirement #1),
  //  (b) the legacy single `assignedTo` column, if a caller still sets it
  //      (kept working, though the new forms no longer populate it), and
  //  (c) the caller themselves, UNLESS they already see every Work Order
  //      (Owner/Admin/Manager) -- this is the v59 fix (a Staff creator
  //      must remain able to see their own new Work Order even if they
  //      didn't add themselves as a technician).
  // No RBAC/permission grant changes: a Staff caller could already set
  // `assignedTo` to any team member on create with zero extra permission
  // (CreateWorkOrderDto never restricted it) -- accepting a list instead of
  // one id is the same pre-existing capability, not a new one. Only
  // work_orders.update holders (Owner/Admin/Manager) can reach update()
  // below, so nothing here grants a Staff caller any ability to change an
  // EXISTING Work Order's technicians.
  private async resolveDesiredTechnicianIds(
    technicianIds: string[] | undefined,
    assignedTo: string | null,
    callerId: string,
  ): Promise<string[]> {
    const teamMemberIds = new Set<string>(technicianIds ?? []);
    if (assignedTo) teamMemberIds.add(assignedTo);
    if (!(await this.canSeeAllWorkOrders(callerId))) {
      const me = await this.teamMemberService.findByUserId(callerId);
      if (me) teamMemberIds.add(me.id);
    }
    return [...teamMemberIds];
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.update')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateWorkOrderDto, @CurrentUser() user: User) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`WorkOrder ${id} not found`);
    const updated = await this.service.update(id, dto);
    // [Multi-technician assignment] `technicianIds` is the COMPLETE desired
    // set when present (even `[]`, meaning "unassign everyone") --
    // reconciled against the existing rows by syncTechnicians(), not
    // merged. Omitted entirely (undefined) means this PATCH doesn't touch
    // technicians at all, so every existing caller that doesn't send the
    // field (or any future one) leaves assignments exactly as they were.
    if (dto.technicianIds === undefined) return updated;
    await this.service.syncTechnicians(id, dto.technicianIds, user.id);
    return this.service.findOne(id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`WorkOrder ${id} not found`);
    await this.service.remove(id);
  }
}
