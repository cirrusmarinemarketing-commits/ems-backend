"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayrollPeriodService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const payroll_period_entity_1 = require("./entities/payroll-period.entity");
const payroll_record_entity_1 = require("../payroll/entities/payroll-record.entity");
const payroll_line_item_entity_1 = require("../payroll-line-items/entities/payroll-line-item.entity");
const payroll_calculation_snapshot_entity_1 = require("../payroll-calculation-snapshots/entities/payroll-calculation-snapshot.entity");
const attendance_record_entity_1 = require("../attendance/entities/attendance-record.entity");
const team_members_service_1 = require("../team-members/team-members.service");
const compensation_service_1 = require("../compensation/compensation.service");
const payroll_components_service_1 = require("../payroll-components/payroll-components.service");
const create_payroll_component_dto_1 = require("../payroll-components/dto/create-payroll-component.dto");
const working_schedules_service_1 = require("../working-schedules/working-schedules.service");
const payroll_policy_service_1 = require("../payroll-policy/payroll-policy.service");
const leave_service_1 = require("../leave/leave.service");
const db_error_util_1 = require("../../common/db-error.util");
// System components auto-provisioned the first time any period is
// calculated -- the engine's only hard-coded assumptions are these five
// component *identities* (what the line item IS), never their amounts.
// Every rate/amount they carry comes from hr.compensation, hr.working_schedules,
// or hr.payroll_policy_settings, all of which are themselves configurable/
// nullable rather than hard-coded (DATABASE_V3.md §31/§32).
const SYSTEM_COMPONENTS = {
    BASE_SALARY: { name: 'Base Salary', type: create_payroll_component_dto_1.PayrollComponentType.EARNING },
    OVERTIME: { name: 'Overtime', type: create_payroll_component_dto_1.PayrollComponentType.EARNING },
    PAID_LEAVE: { name: 'Paid Leave', type: create_payroll_component_dto_1.PayrollComponentType.EARNING },
    SOCIAL_SECURITY: { name: 'Social Security (สปส.)', type: create_payroll_component_dto_1.PayrollComponentType.DEDUCTION },
    UNPAID_LEAVE_DEDUCTION: { name: 'Unpaid Leave Deduction', type: create_payroll_component_dto_1.PayrollComponentType.DEDUCTION },
};
function daysBetweenInclusive(start, end) {
    const ms = new Date(`${end}T00:00:00Z`).getTime() - new Date(`${start}T00:00:00Z`).getTime();
    return Math.round(ms / 86400000) + 1;
}
function clampDate(date, min, max) {
    if (date < min)
        return min;
    if (date > max)
        return max;
    return date;
}
let PayrollPeriodService = class PayrollPeriodService {
    constructor(repository, dataSource, teamMemberService, compensationService, payrollComponentService, workingScheduleService, payrollPolicyService, leaveRequestService) {
        this.repository = repository;
        this.dataSource = dataSource;
        this.teamMemberService = teamMemberService;
        this.compensationService = compensationService;
        this.payrollComponentService = payrollComponentService;
        this.workingScheduleService = workingScheduleService;
        this.payrollPolicyService = payrollPolicyService;
        this.leaveRequestService = leaveRequestService;
    }
    findAll() {
        return this.repository.find({ order: { periodStart: 'DESC' } });
    }
    findOne(id) {
        return this.repository.findOne({ where: { id } });
    }
    async getOrThrow(id) {
        const record = await this.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`PayrollPeriod ${id} not found`);
        return record;
    }
    async create(dto) {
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
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async update(id, dto) {
        await this.getOrThrow(id);
        try {
            await this.repository.update({ id }, dto);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    async remove(id) {
        const current = await this.getOrThrow(id);
        if (current.status !== 'draft') {
            throw new common_1.ConflictException(`payroll_periods ${id} is ${current.status}; only draft periods can be deleted`);
        }
        try {
            await this.repository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async findOrCreateSystemComponent(code, actorId) {
        const existing = await this.payrollComponentService.findByCode(code);
        if (existing)
            return existing;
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
    async calculate(id, calculatedBy) {
        const period = await this.getOrThrow(id);
        if (period.status !== 'draft' && period.status !== 'calculated') {
            throw new common_1.ConflictException(`payroll_periods ${id} is ${period.status}; only draft or calculated periods can be (re)calculated`);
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
        const skipped = [];
        const warnings = [];
        let processed = 0;
        if (!policy) {
            warnings.push('No payroll policy configured as of this period -- Social Security and Overtime pay were not calculated for anyone.');
        }
        else {
            if (policy.socialSecurityEmployeeRate === null) {
                warnings.push('Social Security employee rate is not configured -- no Social Security was deducted for anyone.');
            }
            if (policy.overtimeRateMultiplier === null) {
                warnings.push('Overtime rate multiplier is not configured -- overtime hours were recorded but no overtime pay was calculated.');
            }
        }
        const calendarDays = daysBetweenInclusive(period.periodStart, period.periodEnd);
        await this.dataSource.transaction(async (manager) => {
            const payrollRecordRepo = manager.getRepository(payroll_record_entity_1.PayrollRecord);
            const payrollLineItemRepo = manager.getRepository(payroll_line_item_entity_1.PayrollLineItem);
            const snapshotRepo = manager.getRepository(payroll_calculation_snapshot_entity_1.PayrollCalculationSnapshot);
            const attendanceRecordRepo = manager.getRepository(attendance_record_entity_1.AttendanceRecord);
            const periodRepo = manager.getRepository(payroll_period_entity_1.PayrollPeriod);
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
                    if (leave.payrollTreatment === 'paid')
                        paidLeaveDays += clippedDays;
                    else if (leave.payrollTreatment === 'unpaid')
                        unpaidLeaveDays += clippedDays;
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
                const payTypeMap = { salary: 'salary', hourly: 'hourly', contractor: 'contractor', commission: 'commission' };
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
                }
                else {
                    record = await payrollRecordRepo.save(payrollRecordRepo.create({ employeeId: employee.id, payrollPeriodId: id, createdBy: calculatedBy, ...recordFields }));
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
                        ? { component: components.SOCIAL_SECURITY, amount: ssoAmount, notes: `${(ssoRate * 100).toFixed(2)}% of ${ssoBase.toFixed(2)}` }
                        : null,
                    unpaidLeaveDays > 0
                        ? { component: components.UNPAID_LEAVE_DEDUCTION, amount: unpaidDeduction, notes: `${unpaidLeaveDays.toFixed(2)} approved unpaid leave day(s) @ ${dailyRate.toFixed(2)}/day` }
                        : null,
                ]);
                await snapshotRepo.delete({ payrollRecordId: record.id });
                await snapshotRepo.save(snapshotRepo.create({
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
                }));
                processed += 1;
            }
            await periodRepo.update(id, { status: 'calculated', calculationDate: new Date() });
        });
        return { period: await this.getOrThrow(id), processed, skipped, warnings };
    }
    async replaceSystemLineItems(repo, payrollRecordId, actorId, items) {
        // Delete only this engine's own managed line items (by code), never a
        // manually-added one (e.g. a Transport Allowance the Accountant typed
        // in by hand) -- those must survive a recalculation untouched.
        for (const code of Object.keys(SYSTEM_COMPONENTS)) {
            await repo.delete({ payrollRecordId, componentCodeSnapshot: code });
        }
        for (const item of items) {
            if (!item)
                continue;
            await repo.save(repo.create({
                payrollRecordId,
                componentId: item.component.id,
                componentCodeSnapshot: item.component.code,
                componentNameSnapshot: item.component.name,
                componentType: SYSTEM_COMPONENTS[item.component.code].type,
                amount: item.amount.toString(),
                notes: item.notes,
                createdBy: actorId,
            }));
        }
    }
    async review(id, reviewedBy) {
        const period = await this.getOrThrow(id);
        if (period.status !== 'calculated') {
            throw new common_1.ConflictException(`payroll_periods ${id} is ${period.status}; only calculated periods can be reviewed`);
        }
        const reviewedAt = new Date();
        await this.dataSource.transaction(async (manager) => {
            await manager
                .getRepository(payroll_record_entity_1.PayrollRecord)
                .update({ payrollPeriodId: id, status: 'calculated' }, { status: 'reviewed', reviewedAt, reviewedBy });
            await manager.getRepository(payroll_period_entity_1.PayrollPeriod).update(id, { status: 'reviewed', reviewedAt, reviewedBy });
        });
        return this.getOrThrow(id);
    }
    async approve(id, approvedBy) {
        const period = await this.getOrThrow(id);
        if (period.status !== 'reviewed') {
            throw new common_1.ConflictException(`payroll_periods ${id} is ${period.status}; only reviewed periods can be approved`);
        }
        const approvedAt = new Date();
        await this.dataSource.transaction(async (manager) => {
            await manager
                .getRepository(payroll_record_entity_1.PayrollRecord)
                .update({ payrollPeriodId: id, status: 'reviewed' }, { status: 'approved', approvedAt, approvedBy });
            await manager.getRepository(payroll_period_entity_1.PayrollPeriod).update(id, { status: 'approved', approvedAt, approvedBy });
        });
        return this.getOrThrow(id);
    }
    // hr.guard_payroll_finalization() enforces the actual immutability once
    // each payroll_records row hits 'paid' -- this cascade just performs the
    // legal approved -> paid transition for every row in the period at once.
    async markPaid(id) {
        const period = await this.getOrThrow(id);
        if (period.status !== 'approved') {
            throw new common_1.ConflictException(`payroll_periods ${id} is ${period.status}; only approved periods can be paid`);
        }
        const paidAt = new Date();
        await this.dataSource.transaction(async (manager) => {
            await manager.getRepository(payroll_record_entity_1.PayrollRecord).update({ payrollPeriodId: id, status: 'approved' }, { status: 'paid', paidAt });
            await manager.getRepository(payroll_period_entity_1.PayrollPeriod).update(id, { status: 'paid', paidAt });
        });
        return this.getOrThrow(id);
    }
};
exports.PayrollPeriodService = PayrollPeriodService;
exports.PayrollPeriodService = PayrollPeriodService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(payroll_period_entity_1.PayrollPeriod)),
    __param(1, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.DataSource,
        team_members_service_1.TeamMemberService,
        compensation_service_1.CompensationService,
        payroll_components_service_1.PayrollComponentService,
        working_schedules_service_1.WorkingScheduleService,
        payroll_policy_service_1.PayrollPolicyService,
        leave_service_1.LeaveRequestService])
], PayrollPeriodService);
