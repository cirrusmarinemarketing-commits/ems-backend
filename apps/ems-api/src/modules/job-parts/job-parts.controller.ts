import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JobPartService } from './job-parts.service';
import { CreateJobPartDto } from './dto/create-job-part.dto';
import { UpdateJobPartDto } from './dto/update-job-part.dto';
import { RequestJobPartDto } from './dto/request-job-part.dto';
import { IssueJobPartDto } from './dto/issue-job-part.dto';
import { UseJobPartDto } from './dto/use-job-part.dto';
import { ReturnJobPartDto } from './dto/return-job-part.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsService } from '../auth/permissions.service';
import { TeamMemberService } from '../team-members/team-members.service';
import { WorkAssignmentService } from '../work-assignments/work-assignments.service';
import { User } from '../user-access/entities/user.entity';
import { WarehousesService } from '../inventory/warehouses/warehouses.service';
import { WarehouseStatus } from '../inventory/stock-operations/entities/warehouse.entity';
import { WorkSessionService } from '../work-sessions/work-sessions.service';

const UUID_PARAM = ':id';

// Action endpoints (request/issue/use/return/cancel) rather than a single
// generic PATCH for the status/quantity lifecycle -- the legal transitions
// and quantity math are non-obvious enough (INVENTORY_PARTS_PROPOSAL.md §2)
// that naming the actual business action is clearer than exposing
// { status, quantityIssued, ... } as raw fields for a client to get wrong.
// The DB's state-machine trigger is still the actual authority: an illegal
// call here comes back as a 400 with the trigger's own message, not a silent
// no-op.
//
// [Phase 1 — Authorization Hardening] Job Parts has no permission module of
// its own (confirmed -- core.permissions has no job_parts.* rows, and adding
// one would need a new core.modules row this task doesn't call for). Reuses
// the already-seeded `inventory` module instead: `inventory.read` gates
// every GET (Staff already holds it); `inventory.create` gates every
// stock-affecting/request/edit action (Staff already holds this too, and
// every one of these routes goes through JobPartService's own validated
// lifecycle -- never the raw stock ledger directly -- so this does NOT hand
// technicians the "arbitrary manual stock movement" access the task
// forbids, see stock-movements.controller.ts's own note); `inventory.update`
// (Owner/Admin/Manager only) both gates DELETE and doubles as the "sees/acts
// on every Work Order's Job Parts, not just assigned ones" override,
// mirroring the exact `work_orders.update`-as-override convention
// `work-orders.controller.ts` already uses. Below that override, every
// route scopes to the caller's own `hr.work_assignments` rows -- identical
// mechanism, not a second one.
//
// One residual gap, deliberate and documented rather than silently left:
// a job_parts row created via the legacy `technicianReportId`-only path
// (no `workOrderId` at all -- Decision 2/the approved Stage-2 spec defers
// removing this path to a later phase) has no Work Order to assignment-check
// against. For that narrow case, authentication + the base `inventory.*`
// permission is the only gate available here; closing it fully means
// closing the private-report path itself, which is explicitly out of scope
// for this authorization-only phase.
@Controller('job-parts')
export class JobPartController {
  constructor(
    private readonly service: JobPartService,
    private readonly teamMemberService: TeamMemberService,
    private readonly workAssignmentService: WorkAssignmentService,
    private readonly permissionsService: PermissionsService,
    private readonly warehousesService: WarehousesService,
    // [Ad-hoc-checkin job-parts visibility fix] Already imported into
    // JobPartModule (WorkSessionService's own consumer there is
    // JobPartService, for resolveWorkSessionId()) -- reused here, not a
    // second wiring, to recognize "checked in via Check In to Other Work,
    // no formal assignment" as a real reason to have access.
    private readonly workSessionService: WorkSessionService,
  ) {}

  // [Explicit plan-time warehouse] Thin, narrowed view onto
  // WarehousesService.findAll() -- filters to active-only and trims the
  // shape to just {id, name, code, status}, same as InventoryClientService.
  // listWarehouses() used to (now retired, [Merge step 4g]): the full
  // listing includes every warehouse regardless of status, more than this
  // plan-time selector needs, and other real consumers of the full listing
  // (warehouse management via WarehousesController itself) still need
  // every warehouse. Registered ahead of the UUID_PARAM routes below for
  // readability, same as 'summary' -- no actual ordering conflict, that
  // regex never matches the literal segment 'warehouses'. Same
  // inventory.read gate as every other list endpoint on this controller;
  // no work-assignment scoping needed, a warehouse isn't scoped to a Work
  // Order.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get('warehouses')
  async listWarehouses() {
    const warehouses = await this.warehousesService.findAll();
    return warehouses
      .filter((w) => w.status === WarehouseStatus.ACTIVE)
      .map((w) => ({ id: w.id, name: w.name, code: w.code, status: w.status }));
  }

  private async canSeeAllJobParts(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('inventory.update');
  }

  private async assignedWorkOrderIds(userId: string): Promise<string[]> {
    const me = await this.teamMemberService.findByUserId(userId);
    if (!me) return [];
    const assignments = await this.workAssignmentService.findAll({ teamMemberId: me.id });
    return assignments.filter((a) => a.workOrderId).map((a) => a.workOrderId as string);
  }

  // [Ad-hoc-checkin job-parts visibility fix] "Check In to Other Work"
  // (MyWorkPage.tsx) deliberately requires NO prior hr.work_assignments
  // row -- a technician who used that path legitimately worked the Work
  // Order (a real hr.work_sessions row ties them to it, checked-in at any
  // point, not only a currently-open session) but had no way to ever see
  // or act on the Job Parts from that session. No status filter here on
  // purpose: a completed or even cancelled session still proves they were
  // genuinely checked in to that Work Order at some point, which is the
  // actual signal this is checking for -- not "are they working on it
  // right now."
  private async sessionWorkOrderIds(userId: string): Promise<string[]> {
    const me = await this.teamMemberService.findByUserId(userId);
    if (!me) return [];
    const sessions = await this.workSessionService.findAll({ teamMemberId: me.id });
    return [...new Set(sessions.filter((s) => s.workOrderId).map((s) => s.workOrderId as string))];
  }

  private async hasWorkedOnWorkOrder(userId: string, workOrderId: string): Promise<boolean> {
    const ids = await this.sessionWorkOrderIds(userId);
    return ids.includes(workOrderId);
  }

  // [Ad-hoc-checkin job-parts visibility fix] Widened to accept EITHER a
  // formal assignment OR a real session on this Work Order -- not just
  // the former. Someone with neither is still rejected exactly as before;
  // this only adds a second, equally real way to legitimately qualify,
  // it doesn't loosen the check in the other direction.
  private async assertAssignedToWorkOrder(userId: string, workOrderId: string): Promise<void> {
    const ids = await this.assignedWorkOrderIds(userId);
    if (ids.includes(workOrderId)) return;
    if (await this.hasWorkedOnWorkOrder(userId, workOrderId)) return;
    throw new ForbiddenException('You can only act on Job Parts for Work Orders assigned to you or that you have checked in to');
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get()
  async findAll(
    @CurrentUser() user: User,
    @Query('workOrderId') workOrderId?: string,
    @Query('technicianReportId') technicianReportId?: string,
    // [Session-scoped job parts] Always paired with workOrderId by every
    // real caller (the report page already knows its own Work Order), so
    // this never needs its own permission branch below -- it just narrows
    // whichever workOrderId/no-filter branch already applies. The
    // standalone case (workSessionId with neither workOrderId nor
    // technicianReportId given) falls through to the same "scope to my
    // own assigned Work Orders" safety net as no filter at all.
    @Query('workSessionId') workSessionId?: string,
  ) {
    if (await this.canSeeAllJobParts(user.id)) {
      return this.service.findAll({ workOrderId, technicianReportId, workSessionId });
    }
    if (workOrderId) {
      await this.assertAssignedToWorkOrder(user.id, workOrderId);
      return this.service.findAll({ workOrderId, technicianReportId, workSessionId });
    }
    if (technicianReportId) {
      // Report-scoped query, no Work Order to assignment-check against --
      // see the class-level note on the legacy private-report path.
      return this.service.findAll({ technicianReportId, workSessionId });
    }
    // No workOrderId/technicianReportId given -- scope to the caller's own
    // Work Orders (formal assignment OR a real session -- same widened
    // definition as assertAssignedToWorkOrder, so this fallback doesn't
    // stay narrower than the explicit-workOrderId path above) rather than
    // returning every Job Part company-wide, same as the true
    // no-filter-at-all case (still applies the workSessionId narrowing,
    // if one was given).
    const [assignedIds, sessionIds] = await Promise.all([this.assignedWorkOrderIds(user.id), this.sessionWorkOrderIds(user.id)]);
    const ids = [...new Set([...assignedIds, ...sessionIds])];
    return this.service.findAll({ workOrderIds: ids, workSessionId });
  }

  // [Job Parts / Actual Usage] "Work Order summary should show aggregated
  // totals and actual material cost." Registered before the UUID_PARAM
  // route for readability; no actual ordering conflict since UUID_PARAM's
  // regex never matches the literal path segment "summary".
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get('summary')
  async summary(@CurrentUser() user: User, @Query('workOrderId') workOrderId: string) {
    if (!workOrderId) throw new NotFoundException('workOrderId query param is required');
    if (!(await this.canSeeAllJobParts(user.id))) {
      await this.assertAssignedToWorkOrder(user.id, workOrderId);
    }
    return this.service.summaryForWorkOrder(workOrderId);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`JobPart ${id} not found`);
    if (!(await this.canSeeAllJobParts(user.id)) && record.workOrderId) {
      await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
    }
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.create')
  @Post()
  async create(@Body() dto: CreateJobPartDto, @CurrentUser() user: User) {
    if (dto.workOrderId && !(await this.canSeeAllJobParts(user.id))) {
      await this.assertAssignedToWorkOrder(user.id, dto.workOrderId);
    }
    // [Session-scoped job parts] Resolved the same way issue()/use()/
    // return() below already resolve "who is the caller, as an employee" --
    // used only to auto-detect an active work session (JobPartService.
    // resolveWorkSessionId()); null (no linked hr.team_members row) is a
    // valid, common caller (e.g. an admin planning ahead) and simply skips
    // auto-detection.
    const me = await this.teamMemberService.findByUserId(user.id);
    return this.service.create(dto, user.id, me?.id ?? null);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.create')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateJobPartDto, @CurrentUser() user: User) {
    if (!(await this.canSeeAllJobParts(user.id))) {
      const record = await this.service.findOne(id);
      if (record?.workOrderId) await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
    }
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.create')
  @Post(`${UUID_PARAM}/request`)
  async request(@Param('id') id: string, @Body() dto: RequestJobPartDto, @CurrentUser() user: User) {
    if (!(await this.canSeeAllJobParts(user.id))) {
      const record = await this.service.findOne(id);
      if (record?.workOrderId) await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
    }
    return this.service.request(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.create')
  @Post(`${UUID_PARAM}/issue`)
  async issue(@Param('id') id: string, @Body() dto: IssueJobPartDto, @CurrentUser() user: User) {
    if (!(await this.canSeeAllJobParts(user.id))) {
      const record = await this.service.findOne(id);
      if (record?.workOrderId) await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
    }
    return this.service.issue(id, dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.create')
  @Post(`${UUID_PARAM}/use`)
  async use(@Param('id') id: string, @Body() dto: UseJobPartDto, @CurrentUser() user: User) {
    if (!(await this.canSeeAllJobParts(user.id))) {
      const record = await this.service.findOne(id);
      if (record?.workOrderId) await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
    }
    // job_part_usages.user_id (operations.job_part_usages, formerly
    // team_member_id -- PROGRESS_LOG.md v30) is NOT NULL -- this action
    // fundamentally requires a real employee to attribute the usage to,
    // so a caller with no linked employee profile is rejected outright
    // rather than silently allowed through with a missing actor.
    const me = await this.teamMemberService.findByUserId(user.id);
    if (!me) throw new BadRequestException('No employee profile is linked to this user -- cannot record Job Part usage');
    return this.service.use(id, dto, me.id, user.id);
  }

  // [Job Parts / Work-Order-Centric Usage, v31] "Optionally show the
  // attribution" -- the full per-technician usage history behind this
  // row's quantity_used, fetched on demand (an expandable detail), not
  // baked into every findAll()/summary response.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get(`${UUID_PARAM}/usages`)
  async usages(@Param('id') id: string, @CurrentUser() user: User) {
    if (!(await this.canSeeAllJobParts(user.id))) {
      const record = await this.service.findOne(id);
      if (record?.workOrderId) await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
    }
    return this.service.findUsagesForJobPart(id);
  }

  // [Phase 4 — Work-Order-centric Use Parts view, read-only] Same
  // guard/permission/assignment-scoping as /usages above (identical
  // block, intentionally not refactored into a shared helper for this
  // small addition) -- this route only changes what's returned (the
  // read-model that fills in "Unattributed / Historical Usage" for the
  // pre-v31 legacy rows), never who can call it.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get(`${UUID_PARAM}/usage-breakdown`)
  async usageBreakdown(@Param('id') id: string, @CurrentUser() user: User) {
    if (!(await this.canSeeAllJobParts(user.id))) {
      const record = await this.service.findOne(id);
      if (record?.workOrderId) await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
    }
    return this.service.usageBreakdownForJobPart(id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.create')
  @Post(`${UUID_PARAM}/return`)
  async return_(@Param('id') id: string, @Body() dto: ReturnJobPartDto, @CurrentUser() user: User) {
    if (!(await this.canSeeAllJobParts(user.id))) {
      const record = await this.service.findOne(id);
      if (record?.workOrderId) await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
    }
    return this.service.return(id, dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.create')
  @Post(`${UUID_PARAM}/cancel`)
  async cancel(@Param('id') id: string, @CurrentUser() user: User) {
    if (!(await this.canSeeAllJobParts(user.id))) {
      const record = await this.service.findOne(id);
      if (record?.workOrderId) await this.assertAssignedToWorkOrder(user.id, record.workOrderId);
    }
    return this.service.cancel(id);
  }

  // DB-enforced (operations.protect_job_part_delete): only planned/requested/
  // cancelled rows actually delete -- issued/used/returned come back as a
  // 400 naming the row's status, not a silent success. Elevated-only
  // (inventory.update) -- deletion is more consequential than the
  // create/request/act actions above, and this permission already implies
  // "acts on every Work Order," so no separate assignment check is needed.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.update')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
