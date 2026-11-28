import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { PayrollPeriod } from './entities/payroll-period.entity';
import { PayrollRecord } from '../payroll/entities/payroll-record.entity';
import { PayrollLineItem } from '../payroll-line-items/entities/payroll-line-item.entity';
import { PayrollCalculationSnapshot } from '../payroll-calculation-snapshots/entities/payroll-calculation-snapshot.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { CreatePayrollPeriodDto } from './dto/create-payroll-period.dto';
import { UpdatePayrollPeriodDto } from './dto/update-payroll-period.dto';
import { TeamMemberService } from '../team-members/team-members.service';
import { CompensationService } from '../compensation/compensation.service';
import { PayrollComponentService } from '../payroll-components/payroll-components.service';
import { PayrollComponentType } from '../payroll-components/dto/create-payroll-component.dto';
import { WorkingScheduleService } from '../working-schedules/working-schedules.service';
import { PayrollPolicyService } from '../payroll-policy/payroll-policy.service';
import { LeaveRequestService } from '../leave/leave.service';
import { rethrowDbError } from '../../common/db-error.util';

// System components auto-provisioned the first time any period is
// calculated -- the engine's only hard-coded assumptions are these five
// component *identities* (what the line item IS), never their amounts.
// Every rate/amount they carry comes from hr.compensation, hr.working_schedules,
// or hr.payroll_policy_settings, all of which are themselves configurable/
// nullable rather than hard-coded (DATABASE_V3.md §31/§32).
const SYSTEM_COMPONENTS = {
  BASE_SALARY: { name: 'Base Salary', type: PayrollComponentType.EARNING },
  OVERTIME: { name: 'Overtime', type: PayrollComponentType.EARNING },
  PAID_LEAVE: { name: 'Paid Leave', type: PayrollComponentType.EARNING },
  SOCIAL_SECURITY: { name: 'Social Security (สปส.)', type: PayrollComponentType.DEDUCTION },
  UNPAID_LEAVE_DEDUCTION: { name: 'Unpaid Leave Deduction', type: PayrollComponentType.DEDUCTION },
} as const;
type SystemComponentCode = keyof typeof SYSTEM_COMPONENTS;

export interface CalculateSkip {
  employeeId: string;
  employeeName: string;
  reason: string;
}

export interface CalculateResult {
  period: PayrollPeriod;
  processed: number;
  skipped: CalculateSkip[];
  warnings: string[];
}

function daysBetweenInclusive(start: string, end: string): number {
  const ms = new Date(`${end}T00:00:00Z`).getTime() - new Date(`${start}T00:00:00Z`).getTime();
  return Math.round(ms / 86400000) + 1;
}

function clampDate(date: string, min: string, max: string): string {
  if (date < min) return min;
  if (date > max) return max;
  return date;
}

@Injectable()
export class PayrollPeriodService {
  constructor(
    @InjectRepository(PayrollPeriod)
    private readonly repository: Repository<PayrollPeriod>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly teamMemberService: TeamMemberService,
    private readonly compensationService: CompensationService,
    private readonly payrollComponentService: PayrollComponentService,
    private readonly workingScheduleService: WorkingScheduleService,
    private readonly payrollPolicyService: PayrollPolicyService,
    private readonly leaveRequestService: LeaveRequestService,
  ) {}

  findAll(): Promise<PayrollPeriod[]> {
    return this.repository.find({ order: { periodStart: 'DESC' } });
  }

  findOne(id: string): Promise<PayrollPeriod | null> {
    return this.repository.findOne({ where: { id } });
  }

  private async getOrThrow(id: string): Promise<PayrollPeriod> {
    const record = await this.findOne(id);
    if (!record) throw new NotFoundException(`PayrollPeriod ${id} not found`);
    return record;
  }

  async create(dto: CreatePayrollPeriodDto): Promise<PayrollPeriod> {
    const entity = this.repository.create({
      name: dto.name,
      periodStart: dto.periodStart,
      periodEnd: dto.periodEnd,
      status: 'draft',
      notes: dto.notes ?? null,
      createdBy: dto.createdBy,
    });
    try {
      return await this.repository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdatePayrollPeriodDto): Promise<PayrollPeriod> {
    await this.getOrThrow(id);
    try {
      await this.repository.update({ id }, dto);
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  async remove(id: string): Promise<void> {
    const current = await this.getOrThrow(id);
    if (current.status !== 'draft') {
      throw new ConflictException(`payroll_periods ${id} is ${current.status}; only draft periods can be deleted`);
    }
    try {
      await this.repository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }

  private async findOrCreateSystemComponent(code: SystemComponentCode, actorId: string) {
    const existing = await this.payrollComponentService.findByCode(code);
    if (existing) return existing;
    const def = SYSTEM_COMPONENTS[code];
    return this.payrollComponentService.create({
      code,
      name: def.name,
      componentType: def.type,
      isStatutory: code === 'SOCIAL_SECURITY',
      description: `System-managed: auto-calculated by the payroll engine (DATABASE_V3.md §32), not manually entered.`,
      createdBy: actorId,
    });
  }

  // Bulk-generates/refreshes one draft/calculated hr.payroll_records row per
  // active employee for this period. Per employee, resolves compensation +
  // working schedule as-of the period end date, computes expected hours
  // from the schedule and actual/overtime hours from hr.attendance_records
  // -- the immutable hr.clock_attendance log's derived daily summary, the
  // trusted source for Late/OT per DATABASE_V3.md §33 (NOT hr.work_sessions,
  // which tracks work content, not physical attendance) -- applies approved
  // leave within the period (paid leave has no salary impact; unpaid leave
  // becomes a deduction), auto-calculates Social Security for eligible
  // employees per the configured policy, and freezes every input into a
  // hr.payroll_calculation_snapshot row so later schedule/leave/policy
  // changes never silently alter an already-calculated payroll
  // (DATABASE_V3.md §32). Employees missing compensation or a working
  // schedule are skipped and reported, never guessed at.
  async calculate(id: string, calculatedBy: string): Promise<CalculateResult> {
    const period = await this.getOrThrow(id);
    if (period.status !== 'draft' && period.status !== 'calculated') {
      throw new ConflictException(
        `payroll_periods ${id} is ${period.status}; only draft or calculated periods can be (re)calculated`,
      );
    }

    const components = {
      BASE_SALARY: await this.findOrCreateSystemComponent('BASE_SALARY', calculatedBy),
      OVERTIME: await this.findOrCreateSystemComponent('OVERTIME', calculatedBy),
      PAID_LEAVE: await this.findOrCreateSystemComponent('PAID_LEAVE', calculatedBy),
      SOCIAL_SECURITY: await this.findOrCreateSystemComponent('SOCIAL_SECURITY', calculatedBy),
      UNPAID_LEAVE_DEDUCTION: await this.findOrCreateSystemComponent('UNPAID_LEAVE_DEDUCTION', calculatedBy),
    };

    const policy = await this.payrollPolicyService.findAsOf(period.periodEnd);
    // [Adapt ems-backend to the new core.users schema] `status` is gone --
    // `isActive` is the only active/inactive signal now (same boolean the
    // old 'active'/'inactive' string always mirrored 1:1).
    const employees = (await this.teamMemberService.findAll()).filter((e) => e.isActive);
    const skipped: CalculateSkip[] = [];
    const warnings: string[] = [];
    let processed = 0;

    if (!policy) {
      warnings.push('No payroll policy configured as of this period -- Social Security and Overtime pay were not calculated for anyone.');
    } else {
      if (policy.socialSecurityEmployeeRate === null) {
        warnings.push('Social Security employee rate is not configured -- no Social Security was deducted for anyone.');
      }
      if (policy.overtimeRateMultiplier === null) {
        warnings.push('Overtime rate multiplier is not configured -- overtime hours were recorded but no overtime pay was calculated.');
      }
    }

    const calendarDays = daysBetweenInclusive(period.periodStart, period.periodEnd);

    await this.dataSource.transaction(async (manager) => {
      const payrollRecordRepo = manager.getRepository(PayrollRecord);
      const payrollLineItemRepo = manager.getRepository(PayrollLineItem);
      const snapshotRepo = manager.getRepository(PayrollCalculationSnapshot);
      const attendanceRecordRepo = manager.getRepository(AttendanceRecord);
      const periodRepo = manager.getRepository(PayrollPeriod);

      for (const employee of employees) {
        const compensation = await this.compensationService.findAsOf(employee.id, period.periodEnd);
        if (!compensation) {
          skipped.push({ employeeId: employee.id, employeeName: employee.name, reason: 'no compensation on file as of period end' });
          continue;
        }
        const schedule = await this.workingScheduleService.findAsOf(employee.id, period.periodEnd);
        if (!schedule) {
          skipped.push({ employeeId: employee.id, employeeName: employee.name, reason: 'no working schedule on file as of period end' });
          continue;
        }

        let record = await payrollRecordRepo.findOne({ where: { employeeId: employee.id, payrollPeriodId: id } });
        if (record && record.status !== 'draft' && record.status !== 'calculated') {
          skipped.push({
            employeeId: employee.id,
            employeeName: employee.name,
            reason: `existing payroll record is already ${record.status}; use an adjustment record instead`,
          });
          continue;
        }

        const basicPay = Number(compensation.baseSalary);
        const workingDaysPerWeek = schedule.workingDaysPerWeek;
        const hoursPerDay = Number(schedule.hoursPerDay);
        const expectedWorkingDays = (workingDaysPerWeek / 7) * calendarDays;
        const expectedHours = expectedWorkingDays * hoursPerDay;

        // Actual/overtime hours: from hr.attendance_records, the daily
        // summary derived from the immutable hr.clock_attendance log --
        // the trusted source for Late/OT (DATABASE_V3.md §33), not a
        // period-level "actual - expected" approximation. Overtime is the
        // SUM of each day's already-calculated overtime_hours (itself
        // derived from that day's actual last clock-out vs. the schedule's
        // end_time), so a day with 2h OT and another with none nets to
        // exactly 2h for the period, not an approximation.
        const attendanceInPeriod = await attendanceRecordRepo
          .createQueryBuilder('ar')
          .where('ar.employee_id = :employeeId', { employeeId: employee.id })
          .andWhere('ar.date >= :periodStart AND ar.date <= :periodEnd', { periodStart: period.periodStart, periodEnd: period.periodEnd })
          .getMany();
        const actualHours = attendanceInPeriod.reduce((sum, a) => sum + (a.hoursWorked ? Number(a.hoursWorked) : 0), 0);
        const overtimeHours = attendanceInPeriod.reduce((sum, a) => sum + (a.overtimeHours ? Number(a.overtimeHours) : 0), 0);
        const workedDaysCount = attendanceInPeriod.filter((a) => a.checkInAt).length;

        // Approved leave overlapping the period, clipped to it and split by
        // the reviewer's payroll_treatment decision (never the employee's
        // own requested `type`).
        const approvedLeaves = await this.leaveRequestService.findApprovedOverlapping(employee.id, period.periodStart, period.periodEnd);
        let paidLeaveDays = 0;
        let unpaidLeaveDays = 0;
        for (const leave of approvedLeaves) {
          const totalCalendarDays = daysBetweenInclusive(leave.startDate, leave.endDate);
          const clippedStart = clampDate(leave.startDate, period.periodStart, period.periodEnd);
          const clippedEnd = clampDate(leave.endDate, period.periodStart, period.periodEnd);
          const overlapCalendarDays = daysBetweenInclusive(clippedStart, clippedEnd);
          const clippedDays = totalCalendarDays > 0 ? (Number(leave.days) * overlapCalendarDays) / totalCalendarDays : 0;
          if (leave.payrollTreatment === 'paid') paidLeaveDays += clippedDays;
          else if (leave.payrollTreatment === 'unpaid') unpaidLeaveDays += clippedDays;
        }

        const absentDays = Math.max(0, expectedWorkingDays - workedDaysCount - paidLeaveDays - unpaidLeaveDays);

        // Social Security -- mandatory/automatic for eligible employees,
        // never manually entered. Eligibility + rate + cap all come from
        // configuration, never hard-coded.
        const ssoEligible = policy?.socialSecurityEligibleEmploymentTypes.includes(employee.employmentType) ?? false;
        const ssoRate = policy?.socialSecurityEmployeeRate !== null && policy?.socialSecurityEmployeeRate !== undefined ? Number(policy.socialSecurityEmployeeRate) : null;
        const ssoCap = policy?.socialSecuritySalaryCap !== null && policy?.socialSecuritySalaryCap !== undefined ? Number(policy.socialSecuritySalaryCap) : null;
        const ssoBase = ssoCap !== null ? Math.min(basicPay, ssoCap) : basicPay;
        const ssoAmount = ssoEligible && ssoRate !== null ? Math.round(ssoBase * ssoRate * 100) / 100 : 0;

        // Overtime pay -- hours are always computed; the dollar amount only
        // if a rate multiplier is configured ("keep the hours calculated
        // automatically and make the amount/rate configurable").
        const otMultiplier = policy?.overtimeRateMultiplier !== null && policy?.overtimeRateMultiplier !== undefined ? Number(policy.overtimeRateMultiplier) : null;
        const hourlyEquivalent = expectedHours > 0 ? basicPay / expectedHours : 0;
        const otAmount = otMultiplier !== null ? Math.round(overtimeHours * hourlyEquivalent * otMultiplier * 100) / 100 : 0;

        // Unpaid leave deduction -- a per-day rate derived from this same
        // period's expected working days, applied only to unpaid days.
        const dailyRate = expectedWorkingDays > 0 ? basicPay / expectedWorkingDays : 0;
        const unpaidDeduction = Math.round(dailyRate * unpaidLeaveDays * 100) / 100;

        const payTypeMap: Record<string, string> = { salary: 'salary', hourly: 'hourly', contractor: 'contractor', commission: 'commission' };
        const payType = payTypeMap[compensation.compensationType] ?? 'salary';
        const recordFields = {
          department: employee.department ?? null,
          // [Adapt ems-backend to the new core.users schema] job_title
          // (what this payroll record's own `role` field used to snapshot
          // from TeamMember.role) is dropped outright, no replacement --
          // nothing left to copy, so this is always null now.
          role: null,
          payPeriodStart: period.periodStart,
          payPeriodEnd: period.periodEnd,
          payDate: period.periodEnd,
          payType,
          basicPay: basicPay.toString(),
          overtime: otAmount.toString(),
          socialSecurity: ssoAmount.toString(),
          otherDeductions: unpaidDeduction.toString(),
          status: 'calculated',
        };

        if (record) {
          await payrollRecordRepo.update(record.id, recordFields);
          record = await payrollRecordRepo.findOneOrFail({ where: { id: record.id } });
        } else {
          record = await payrollRecordRepo.save(
            payrollRecordRepo.create({ employeeId: employee.id, payrollPeriodId: id, createdBy: calculatedBy, ...recordFields }),
          );
        }

        await this.replaceSystemLineItems(payrollLineItemRepo, record.id, calculatedBy, [
          { component: components.BASE_SALARY, amount: basicPay, notes: null },
          overtimeHours > 0
            ? { component: components.OVERTIME, amount: otAmount, notes: `${overtimeHours.toFixed(2)}h @ ${otMultiplier ?? '(rate not configured)'}x` }
            : null,
          paidLeaveDays > 0
            ? { component: components.PAID_LEAVE, amount: 0, notes: `${paidLeaveDays.toFixed(2)} approved paid leave day(s) -- no salary impact` }
            : null,
          ssoEligible && ssoAmount > 0
            ? { component: components.SOCIAL_SECURITY, amount: ssoAmount, notes: `${(ssoRate! * 100).toFixed(2)}% of ${ssoBase.toFixed(2)}` }
            : null,
          unpaidLeaveDays > 0
            ? { component: components.UNPAID_LEAVE_DEDUCTION, amount: unpaidDeduction, notes: `${unpaidLeaveDays.toFixed(2)} approved unpaid leave day(s) @ ${dailyRate.toFixed(2)}/day` }
            : null,
        ]);

        await snapshotRepo.delete({ payrollRecordId: record.id });
        await snapshotRepo.save(
          snapshotRepo.create({
            payrollRecordId: record.id,
            workingScheduleId: schedule.id,
            policySettingsId: policy?.id ?? null,
            workingDaysPerWeekUsed: workingDaysPerWeek,
            hoursPerDayUsed: hoursPerDay.toString(),
            workingDaysInPeriod: expectedWorkingDays.toFixed(2),
            expectedHours: expectedHours.toFixed(2),
            actualHours: actualHours.toFixed(2),
            overtimeHours: overtimeHours.toFixed(2),
            overtimeRateMultiplierUsed: otMultiplier?.toString() ?? null,
            paidLeaveDays: paidLeaveDays.toFixed(2),
            unpaidLeaveDays: unpaidLeaveDays.toFixed(2),
            absentDays: absentDays.toFixed(2),
            socialSecurityEligible: ssoEligible,
            socialSecurityRateUsed: ssoRate?.toString() ?? null,
            socialSecurityBaseUsed: ssoEligible ? ssoBase.toString() : null,
            createdBy: calculatedBy,
          }),
        );

        processed += 1;
      }

      await periodRepo.update(id, { status: 'calculated', calculationDate: new Date() });
    });

    return { period: await this.getOrThrow(id), processed, skipped, warnings };
  }

  private async replaceSystemLineItems(
    repo: Repository<PayrollLineItem>,
    payrollRecordId: string,
    actorId: string,
    items: ({ component: { id: string; code: string; name: string }; amount: number; notes: string | null } | null)[],
  ): Promise<void> {
    // Delete only this engine's own managed line items (by code), never a
    // manually-added one (e.g. a Transport Allowance the Accountant typed
    // in by hand) -- those must survive a recalculation untouched.
    for (const code of Object.keys(SYSTEM_COMPONENTS)) {
      await repo.delete({ payrollRecordId, componentCodeSnapshot: code });
    }
    for (const item of items) {
      if (!item) continue;
      await repo.save(
        repo.create({
          payrollRecordId,
          componentId: item.component.id,
          componentCodeSnapshot: item.component.code,
          componentNameSnapshot: item.component.name,
          componentType: SYSTEM_COMPONENTS[item.component.code as SystemComponentCode].type,
          amount: item.amount.toString(),
          notes: item.notes,
          createdBy: actorId,
        }),
      );
    }
  }

  async review(id: string, reviewedBy: string): Promise<PayrollPeriod> {
    const period = await this.getOrThrow(id);
    if (period.status !== 'calculated') {
      throw new ConflictException(`payroll_periods ${id} is ${period.status}; only calculated periods can be reviewed`);
    }
    const reviewedAt = new Date();
    await this.dataSource.transaction(async (manager) => {
      await manager
        .getRepository(PayrollRecord)
        .update({ payrollPeriodId: id, status: 'calculated' }, { status: 'reviewed', reviewedAt, reviewedBy });
      await manager.getRepository(PayrollPeriod).update(id, { status: 'reviewed', reviewedAt, reviewedBy });
    });
    return this.getOrThrow(id);
  }

  async approve(id: string, approvedBy: string): Promise<PayrollPeriod> {
    const period = await this.getOrThrow(id);
    if (period.status !== 'reviewed') {
      throw new ConflictException(`payroll_periods ${id} is ${period.status}; only reviewed periods can be approved`);
    }
    const approvedAt = new Date();
    await this.dataSource.transaction(async (manager) => {
      await manager
        .getRepository(PayrollRecord)
        .update({ payrollPeriodId: id, status: 'reviewed' }, { status: 'approved', approvedAt, approvedBy });
      await manager.getRepository(PayrollPeriod).update(id, { status: 'approved', approvedAt, approvedBy });
    });
    return this.getOrThrow(id);
  }

  // hr.guard_payroll_finalization() enforces the actual immutability once
  // each payroll_records row hits 'paid' -- this cascade just performs the
  // legal approved -> paid transition for every row in the period at once.
  async markPaid(id: string): Promise<PayrollPeriod> {
    const period = await this.getOrThrow(id);
    if (period.status !== 'approved') {
      throw new ConflictException(`payroll_periods ${id} is ${period.status}; only approved periods can be paid`);
    }
    const paidAt = new Date();
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(PayrollRecord).update({ payrollPeriodId: id, status: 'approved' }, { status: 'paid', paidAt });
      await manager.getRepository(PayrollPeriod).update(id, { status: 'paid', paidAt });
    });
    return this.getOrThrow(id);
  }
}
