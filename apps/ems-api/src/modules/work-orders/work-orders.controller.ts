import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { WorkOrderService } from './work-orders.service';
import { CreateWorkOrderDto } from './dto/create-work-order.dto';
import { UpdateWorkOrderDto } from './dto/update-work-order.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsService } from '../auth/permissions.service';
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
// introduced), via WorkAssignmentService, scoped directly by the
// authenticated caller's own core.users.id. [Backend identity model
// cleanup, claude_prompt.txt] No TeamMemberService dependency here any
// more -- it previously only re-resolved the caller's own id through a
// TeamMember-specific lookup that always returned the same id already
// in hand.
@Controller('work-orders')
export class WorkOrderController {
  constructor(
    private readonly service: WorkOrderService,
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
    const assignments = await this.workAssignmentService.findAll({ userId });
    return assignments.filter((a) => a.workOrderId).map((a) => a.workOrderId as string);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(@CurrentUser() user: User, @Query('search') search?: string) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'work_orders.read');
    if (await this.canSeeAllWorkOrders(user.id)) return this.service.findAll(search);
    const ids = await this.assignedWorkOrderIds(user.id);
    // No assigned Work Orders -- nothing is "theirs", so they see nothing,
    // never every Work Order by default.
    return this.service.findByIds(ids, search);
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
    const userIds = await this.resolveDesiredTechnicianIds(dto.technicianIds, created.assignedTo, user.id);
    if (userIds.length > 0) {
      await this.service.syncTechnicians(created.id, userIds, user.id);
    }
    // [Complete Ship Repair Backend Requirements, Requirement 1] Same
    // "complete desired collection when present at all" semantics as
    // technicianIds above -- quotationIds is checked for `undefined`
    // specifically (not falsy), so an explicit `[]` still runs the sync
    // (a no-op against a brand-new Work Order, but exercised the same way
    // update() exercises it).
    if (dto.quotationIds !== undefined) {
      await this.service.syncQuotations(created.id, dto.quotationIds);
    }
    if (userIds.length === 0 && dto.quotationIds === undefined) return created;
    return this.service.findOne(created.id);
  }

  // [Multi-technician assignment / Work Order visibility fix -- create]
  // Merges every source of "who should be assigned to this brand-new Work
  // Order" into one set of core.users ids, all reconciled through the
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
    const userIds = new Set<string>(technicianIds ?? []);
    if (assignedTo) userIds.add(assignedTo);
    if (!(await this.canSeeAllWorkOrders(callerId))) {
      userIds.add(callerId);
    }
    return [...userIds];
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
    let technicianSyncRan = false;
    if (dto.technicianIds !== undefined) {
      await this.service.syncTechnicians(id, dto.technicianIds, user.id);
      technicianSyncRan = true;
    }
    // [Complete Ship Repair Backend Requirements, Requirement 1] Same
    // "complete desired collection when present, untouched when omitted"
    // semantics as technicianIds -- a separate, independent field, so a
    // PATCH can update either, both, or neither in one call.
    if (dto.quotationIds !== undefined) {
      await this.service.syncQuotations(id, dto.quotationIds);
    }
    if (!technicianSyncRan && dto.quotationIds === undefined) return updated;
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
