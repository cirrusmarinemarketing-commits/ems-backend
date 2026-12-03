import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { PayrollRecordService } from './payroll.service';
import { CreatePayrollRecordDto } from './dto/create-payroll-record.dto';
import { UpdatePayrollRecordDto } from './dto/update-payroll-record.dto';
import { UpdateEmployeeRateDto } from './dto/update-employee-rate.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../user-access/entities/user.entity';
import { CompensationService } from '../compensation/compensation.service';
import { CompensationType, PaymentFrequency } from '../compensation/dto/create-compensation.dto';
import { TeamMemberService } from '../team-members/team-members.service';
import { PermissionsService } from '../auth/permissions.service';
import { toBangkokDateKey } from '../../common/bangkok-time.util';

const UUID_PARAM = ':id';

@Controller('payroll')
export class PayrollRecordController {
  constructor(
    private readonly service: PayrollRecordService,
    // [Employee Salary Data Migration, Backend API and Authorization,
    // claude_prompt.txt] Used only by the two Flutter-compatibility routes
    // below (`GET /employees`, `PATCH /employees/:employeeId/rate`) --
    // reused rather than duplicated, per the task's own "reuse existing
    // Backend routes and services wherever possible."
    private readonly compensationService: CompensationService,
    private readonly teamMemberService: TeamMemberService,
    // [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
    // Finding 1] Used by findAll/findOne's self-scoping check below.
    private readonly permissionsService: PermissionsService,
  ) {}

  // [v224, Finding 1] `payroll.read` alone used to be the ONLY gate on
  // this whole controller's reads -- confirmed live (v220) that the
  // Technician role holds `payroll.read`, and v223's audit confirmed
  // findAll/findOne had NO additional ownership check, so a Technician
  // could retrieve ANY employee's calculated pay (basicPay/grossPay/
  // netPay/hourlyRate, directly on PayrollRecord) by supplying a
  // different employeeId or by calling unscoped. Fixed by reusing the
  // existing `compensation.read` permission (the "approved compensation/
  // payroll permission model" v221/v222 already established) as the
  // elevated tier: holding only `payroll.read` now means "my own records
  // only"; holding `compensation.read` as well means "any employee's,
  // same as /compensation and /payroll/employees already work." This
  // does not require a new permission code or a new grant -- every role
  // that needs to see other employees' payroll already holds
  // compensation.read from v221's migration, and a Technician's existing
  // payroll.read keeps working for their OWN records, satisfying "do not
  // simply remove all access for Technicians if they need to view their
  // own payroll-related records."
  private async canViewAllPayroll(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('compensation.read');
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get()
  async findAll(
    @CurrentUser() user: User,
    @Query('employeeId') employeeId?: string,
    @Query('payrollPeriodId') payrollPeriodId?: string,
    @Query('status') status?: string,
  ) {
    const canViewAll = await this.canViewAllPayroll(user.id);
    // Non-elevated caller: ignore whatever employeeId was supplied (if
    // any) and always resolve to the caller's own records -- same "do
    // not trust a client-supplied employeeId for own-salary requests"
    // principle v221 applied to /compensation/current.
    const scopedEmployeeId = canViewAll ? employeeId : user.id;
    return this.service.findAll({ employeeId: scopedEmployeeId, payrollPeriodId, status });
  }

  // [Employee Salary Data Migration, Backend API and Authorization,
  // claude_prompt.txt] `GET /payroll/employees` -- the exact path
  // PayrollService.getEmployeesPayroll() (cirrus-ems-app) already calls.
  // Previously 400'd with "Invalid id format": this literal path was
  // being swallowed by `GET /payroll/:id` below, which attempted to parse
  // "employees" as a UUID. The fix is route ordering, not new routing
  // logic -- NestJS/Express match a controller's routes in registration
  // order, so this static route must be (and now is) registered BEFORE
  // the dynamic `:id` route for "employees" to ever reach it. Gated on
  // `compensation.read` (not `payroll.read`) since it exposes every
  // employee's salary in bulk -- "Do not expose salary information
  // through general employee-listing APIs to unauthorized users."
  // Composes TeamMemberService.findAll() (the existing employee roster)
  // with CompensationService.findCurrentForEmployees() (existing
  // service, batched) rather than querying either table directly here.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('compensation.read')
  @Get('employees')
  async findAllEmployeesPayroll() {
    const members = await this.teamMemberService.findAll();
    const compensationByEmployee = await this.compensationService.findCurrentForEmployees(
      members.map((m) => m.id),
    );
    const employees = members.map((m) => {
      const comp = compensationByEmployee.get(m.id);
      const amount = comp ? Number(comp.baseSalary) : null;
      const isHourly = comp?.compensationType === 'hourly';
      return {
        employeeId: m.id,
        name: m.name,
        employeeCode: m.employeeCode,
        department: m.department,
        employmentType: m.employmentType,
        employmentStatus: m.isActive ? 'active' : 'inactive',
        salary: isHourly ? null : amount,
        hourlyRate: isHourly ? amount : null,
        items: [],
      };
    });
    return { employees };
  }

  // [Employee Salary Data Migration, Backend API and Authorization,
  // claude_prompt.txt] `PATCH /payroll/employees/:employeeId/rate` -- the
  // exact path PayrollService.updateEmployeeRate() (cirrus-ems-app)
  // already calls (previously a clean 404, no such route existed at all).
  // Per Phase 5's explicit requirement, this NEVER updates or deletes an
  // existing hr.compensation row -- it always creates a brand-new
  // effective-dated one via the existing CompensationService.create(),
  // same append-only contract every other compensation write already
  // follows. Gated on `compensation.create` (the same permission the
  // "real" `POST /compensation` route already uses for this action).
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('compensation.create')
  @Patch('employees/:employeeId/rate')
  updateEmployeeRate(
    @Param('employeeId') employeeId: string,
    @Body() dto: UpdateEmployeeRateDto,
    @CurrentUser() user: User,
  ) {
    const isHourly = dto.hourlyRate !== undefined && dto.hourlyRate !== null;
    const amount = isHourly ? dto.hourlyRate : dto.salary;
    if (amount === undefined || amount === null) {
      throw new NotFoundException('Either hourlyRate or salary is required');
    }
    return this.compensationService.create({
      employeeId,
      compensationType: isHourly ? CompensationType.HOURLY : CompensationType.SALARY,
      baseSalary: amount,
      paymentFrequency: isHourly ? PaymentFrequency.HOURLY : PaymentFrequency.MONTHLY,
      effectiveDate: toBangkokDateKey(new Date()),
      notes: 'Set via Payroll Management (compatibility route)',
      createdBy: user.id,
    });
  }

  // [v224, Finding 1] Same self-scoping as findAll above -- a
  // non-elevated caller may only fetch their own record by id.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`PayrollRecord ${id} not found`);
    if (record.employeeId !== user.id && !(await this.canViewAllPayroll(user.id))) {
      throw new ForbiddenException('You can only view your own payroll records');
    }
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.create')
  @Post()
  create(@Body() dto: CreatePayrollRecordDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.update')
  @Patch(UUID_PARAM)
  update(@Param('id') id: string, @Body() dto: UpdatePayrollRecordDto) {
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    await this.service.remove(id);
  }

  // [Actor-trust fix] userId used to be a client-supplied StatusActorDto
  // field -- any caller holding payroll.approve could record an arbitrary
  // actor id, not necessarily themselves. Resolved from the authenticated
  // caller instead, same as job-parts/technician-reports' equivalent
  // fixes. This route was already correctly gated on payroll.approve --
  // this only changes WHOSE id gets recorded, not whether the call is
  // allowed.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.approve')
  @Post(`${UUID_PARAM}/review`)
  review(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.review(id, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.approve')
  @Post(`${UUID_PARAM}/approve`)
  approve(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.approve(id, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.approve')
  @Post(`${UUID_PARAM}/pay`)
  markPaid(@Param('id') id: string) {
    return this.service.markPaid(id);
  }
}
