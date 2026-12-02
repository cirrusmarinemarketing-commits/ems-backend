import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { TechnicianReportService } from './technician-reports.service';
import { CreateTechnicianReportDto } from './dto/create-technician-report.dto';
import { UpdateTechnicianReportDto } from './dto/update-technician-report.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsService } from '../auth/permissions.service';
import { TeamMemberService } from '../team-members/team-members.service';
import { User } from '../user-access/entities/user.entity';

const UUID_PARAM = ':id';

// [Self-service draft editing] Fields an Admin/HR caller (technician_
// reports.update, rule (a)) may always touch, but a technician editing
// only their OWN still-draft report (rule (b)) must not -- otherwise
// widening the update route would silently break two explicit,
// pre-existing rules from v17: "Technician MUST NOT be able to change the
// Labor rate/value" (create-technician-report.dto.ts) and "Technician: can
// VIEW the values but CANNOT edit Start Time or End Time" (Technician
// ReportFormDialog.tsx, ems-frontend). Also restricted: identity/lineage
// fields (who this report belongs to, what job it documents, its invoice
// link) -- reassigning those is an administrative correction, not
// "writing up my own report." Not part of the task's literal text; added
// because reusing UpdateTechnicianReportDto unchanged for self-service
// would otherwise reopen both rules the moment a technician can reach this
// endpoint at all.
const SELF_SERVICE_RESTRICTED_FIELDS = [
  'technicianId',
  'projectId',
  'workOrderId',
  'scheduledJobId',
  'workSessionId',
  'invoiceId',
  'externalInvoiceReference',
  'startTime',
  'endTime',
  'laborRate',
] as const satisfies readonly (keyof UpdateTechnicianReportDto)[];

// [Self-service draft editing] TechnicianReportFormDialog (ems-frontend)
// always resends workOrderId/startTime/endTime in an EDIT payload,
// unconditionally, whether the technician actually touched them or not
// (its Admin/HR-only edit path was never built to omit unchanged fields --
// confirmed live in that file's onSubmit). Rejecting on mere PRESENCE
// would therefore reject every real self-edit outright, even one that
// only ever touched workDescription. Compares against the report's
// CURRENT STORED value instead -- a restricted field is only actually
// blocked if the caller is trying to CHANGE it, which is the real
// property being protected here.
function restrictedFieldActuallyChanged(field: (typeof SELF_SERVICE_RESTRICTED_FIELDS)[number], incoming: unknown, current: unknown): boolean {
  if (current instanceof Date) {
    return new Date(incoming as string).getTime() !== current.getTime();
  }
  if (field === 'laborRate') {
    return Number(current) !== Number(incoming);
  }
  return (current ?? null) !== (incoming ?? null);
}

// [v17 -- Technician Report workflow and access control] Every route here
// requires a real authenticated caller (JwtAuthGuard) and, for most
// routes, the matching core.permissions grant (PermissionGuard +
// @RequirePermission), reusing the exact same mechanism §38 built for
// user-access -- no second authorization system. `technician_reports.
// update` is the signal that distinguishes "Admin/HR" (Owner/Admin/Manager
// already hold it in the seeded RBAC graph) from "Technician" (Staff holds
// create+read only): whoever has update can see and edit every report,
// any status, always.
//
// [Self-service draft editing] update() is the one exception to the
// blanket PermissionGuard gate: it also allows a caller with NO
// technician_reports.update grant through, but only when the report's
// CURRENT STORED status is 'draft' and it's their own (hr.team_members.
// user_id -> technicianId, same lookup used everywhere else in this
// controller) -- checked against the real row every time, never the
// client-supplied status in the request body, so a technician can't PATCH
// {"status":"draft",...} to reopen an already-submitted report. See
// SELF_SERVICE_RESTRICTED_FIELDS above for the fields still off-limits
// even on their own draft.
@Controller('technician-reports')
export class TechnicianReportController {
  constructor(
    private readonly service: TechnicianReportService,
    private readonly teamMemberService: TeamMemberService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private async canSeeAllReports(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('technician_reports.update');
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(@CurrentUser() user: User) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'technician_reports.read');
    if (await this.canSeeAllReports(user.id)) return this.service.findAll();
    const me = await this.teamMemberService.findByUserId(user.id);
    // No linked employee identity -- nothing is "their own", so they see
    // nothing, never every report by default.
    if (!me) return [];
    return this.service.findAll(me.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'technician_reports.read');
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`TechnicianReport ${id} not found`);
    if (await this.canSeeAllReports(user.id)) return record;
    const me = await this.teamMemberService.findByUserId(user.id);
    if (!me || record.technicianId !== me.id) {
      throw new ForbiddenException('You can only view your own Technician Reports');
    }
    return record;
  }

  // [Ownership guard, v98] technicianId/createdBy are derived from the
  // authenticated caller by default -- "technician identity should remain
  // controlled by the backend" -- UNLESS the caller holds
  // technician_reports.update (Owner/Admin/Manager) and explicitly names a
  // different technicianId, mirroring the exact "own record unless
  // elevated" shape update() already uses (rule (a) vs rule (b) below).
  // Runs BEFORE and independently of Stage 1's WO/time precondition
  // (below, and inside TechnicianReportService.create()) -- even if that
  // precondition is loosened further later, a Staff-tier caller still
  // cannot get past this check to create a report attributed to someone
  // else. A caller with no linked team_members row at all (a genuine
  // non-human account, e.g. ems-service -- see v97) is rejected with a
  // clear message rather than silently let through, same as before this
  // change: this endpoint should never be hit by a service account.
  @UseGuards(JwtAuthGuard)
  @Post()
  async create(@Body() dto: CreateTechnicianReportDto, @CurrentUser() user: User) {
    await this.permissionsService.assertPermissionOrTechnician(user.id, 'technician_reports.create');
    const me = await this.teamMemberService.findByUserId(user.id);
    const canManage = await this.canSeeAllReports(user.id);

    let technicianId: string;
    if (dto.technicianId) {
      if (!canManage && (!me || dto.technicianId !== me.id)) {
        throw new ForbiddenException(
          'You can only create a Technician Report for yourself -- only an Admin/HR account (technician_reports.update) can create one for someone else',
        );
      }
      technicianId = dto.technicianId;
    } else {
      if (!me) throw new BadRequestException('No employee profile is linked to this user -- cannot create a Technician Report');
      technicianId = me.id;
    }

    // [Backend is_technician enforcement] Field-job authoring
    // specifically -- checked against the report's actual TARGET
    // (technicianId, resolved above), not the caller, so an elevated
    // Admin/Manager creating a Work-Order report on a real technician's
    // behalf is judged by that technician's own is_technician status, not
    // the Admin's own (an Admin is very likely not_technician themselves,
    // which would incorrectly reject an otherwise-legitimate on-behalf-of
    // create if this checked the caller instead). The office-employee path
    // (projectId, no workOrderId) stays open regardless -- a non-technician
    // legitimately files THIS kind of report, just never a
    // Work-Order-anchored one. Does not touch update() below at all --
    // Admin/HR's technician_reports.update path can still correct/manage
    // any report regardless of who filed it or their is_technician status.
    if (dto.workOrderId || dto.scheduledJobId) {
      const technician = await this.teamMemberService.findOne(technicianId);
      if (!technician) throw new NotFoundException(`team member ${technicianId} not found`);
      if (!technician.isTechnician) {
        throw new ForbiddenException(
          dto.technicianId && canManage
            ? `${technician.name} is not a technician account -- only technician accounts can have a Work Order Technician Report created for them`
            : 'Only technician accounts can create a Work Order Technician Report',
        );
      }
    }

    return this.service.create(technicianId, user.id, dto);
  }

  // No @RequirePermission here on purpose -- PermissionGuard would reject
  // a plain technician before this handler ever ran, and rule (b) below
  // needs to run first. JwtAuthGuard alone still requires a real
  // authenticated caller.
  @UseGuards(JwtAuthGuard)
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateTechnicianReportDto, @CurrentUser() user: User) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`TechnicianReport ${id} not found`);

    // Rule (a): unchanged -- Admin/HR may edit any report, any status,
    // any field.
    if (await this.canSeeAllReports(user.id)) {
      return this.service.update(id, dto);
    }

    // Rule (b): a caller with no update grant may still edit -- but only
    // their OWN report, and only while its CURRENT STORED status is
    // 'draft'. existing.status is the real row just read above, never
    // dto.status -- an already-submitted report can't be reopened by
    // sending {"status":"draft"} in the same request that also tries to
    // edit it.
    const me = await this.teamMemberService.findByUserId(user.id);
    const isOwnDraft = !!me && existing.technicianId === me.id && existing.status === 'draft';
    if (!isOwnDraft) {
      throw new ForbiddenException(
        'You can only edit your own Technician Report while it is still draft; once submitted, only Admin/HR (technician_reports.update) can change it',
      );
    }

    const restrictedFieldsChanged = SELF_SERVICE_RESTRICTED_FIELDS.filter(
      (field) => dto[field] !== undefined && restrictedFieldActuallyChanged(field, dto[field], existing[field]),
    );
    if (restrictedFieldsChanged.length > 0) {
      throw new ForbiddenException(
        `Cannot change these fields on your own report: ${restrictedFieldsChanged.join(', ')} -- only Admin/HR (technician_reports.update) can change them`,
      );
    }

    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('technician_reports.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`TechnicianReport ${id} not found`);
    await this.service.remove(id);
  }
}
