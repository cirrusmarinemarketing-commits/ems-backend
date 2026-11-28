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
exports.ClockAttendanceService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const clock_attendance_entity_1 = require("./entities/clock-attendance.entity");
const attendance_record_entity_1 = require("../entities/attendance-record.entity");
const query_attendance_dto_1 = require("../dto/query-attendance.dto");
const working_schedules_service_1 = require("../../working-schedules/working-schedules.service");
const db_error_util_1 = require("../../../common/db-error.util");
const attach_user_name_util_1 = require("../../../common/attach-user-name.util");
const bangkok_time_util_1 = require("../../../common/bangkok-time.util");
const work_session_entity_1 = require("../../work-sessions/entities/work-session.entity");
const overtime_constant_1 = require("../../../common/overtime.constant");
// claude_prompt.txt (v135 -- Exclusive Bangkok Date Boundary Hardening):
// a PostgreSQL `timestamptz` column supports microsecond precision; a
// JavaScript `Date` cannot represent anything finer than a millisecond.
// An inclusive `<= 23:59:59.999` upper boundary is therefore not
// structurally guaranteed to cover a timestamp between `.999000` and the
// true next-day boundary, even though no writer in this codebase
// currently produces one (v134 audit). `Date.UTC(...)` is used (not the
// local Node process's own timezone) so this rolls over month/year
// boundaries correctly regardless of what timezone the server runs in --
// out-of-range day values normalize automatically (e.g. day 31 in a
// 30-day month becomes day 1 of the next month).
function nextBangkokDateKey(dateKey) {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}
let ClockAttendanceService = class ClockAttendanceService {
    constructor(clockAttendanceRepository, attendanceRecordRepository, workSessionRepository, workingScheduleService) {
        this.clockAttendanceRepository = clockAttendanceRepository;
        this.attendanceRecordRepository = attendanceRecordRepository;
        this.workSessionRepository = workSessionRepository;
        this.workingScheduleService = workingScheduleService;
    }
    attachName(row) {
        return (0, attach_user_name_util_1.attachUserNames)(this.clockAttendanceRepository.manager, [row], (r) => r.userId, (r, name) => (r.employeeName = name)).then(([r]) => r);
    }
    // claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
    // Filtering & Opt-in Pagination §5.2): `hr.clock_attendance.timestamp`
    // is `timestamptz`, not a plain date -- comparing it directly against a
    // bare `YYYY-MM-DD` string would silently compare against UTC midnight,
    // not Bangkok midnight. `bangkokDateBounds()` (already used by
    // `refreshDailyAttendanceRecord` below for the identical kind of
    // boundary computation) supplies the inclusive lower (`from`) boundary;
    // `nextBangkokDateKey()` above supplies an exclusive upper boundary
    // (v135) -- `timestamp < the day after "to" begins` -- rather than
    // `bangkokDateBounds(to).end`'s inclusive-but-millisecond-limited value
    // (see this function's own history for why). `bangkokDateBounds()`
    // itself is unmodified; only this file's own use of it changed.
    buildTimestampWhere(options) {
        if (!options?.from && !options?.to)
            return {};
        const start = options?.from ? (0, bangkok_time_util_1.bangkokDateBounds)(options.from).start : undefined;
        const exclusiveEnd = options?.to ? (0, bangkok_time_util_1.bangkokDateBounds)(nextBangkokDateKey(options.to)).start : undefined;
        if (start && exclusiveEnd)
            return { timestamp: (0, typeorm_2.And)((0, typeorm_2.MoreThanOrEqual)(start), (0, typeorm_2.LessThan)(exclusiveEnd)) };
        if (start)
            return { timestamp: (0, typeorm_2.MoreThanOrEqual)(start) };
        return { timestamp: (0, typeorm_2.LessThan)(exclusiveEnd) };
    }
    // claude_prompt.txt (v133): `options` is new and entirely optional --
    // every existing caller keeps working unmodified by simply never
    // passing it, getting the exact same unbounded result as before, with
    // `timestamp DESC, id DESC` replacing the old `timestamp DESC` alone
    // (§5.2 "Use timestamp DESC, id DESC ordering" -- `id` is `uuid`, a
    // deterministic tie-breaker, not a chronological field). `.find()`, not
    // `.findAndCount()` -- the approved response never exposes a total
    // count (§3.3).
    async findAll(options) {
        (0, query_attendance_dto_1.assertValidAttendanceQuery)(options);
        const findOptions = {
            where: this.buildTimestampWhere(options),
            order: { timestamp: 'DESC', id: 'DESC' },
        };
        if (options?.limit) {
            findOptions.take = options.limit;
            findOptions.skip = ((options.page ?? 1) - 1) * options.limit;
        }
        const rows = await this.clockAttendanceRepository.find(findOptions);
        return (0, attach_user_name_util_1.attachUserNames)(this.clockAttendanceRepository.manager, rows, (r) => r.userId, (r, name) => (r.employeeName = name));
    }
    async findOne(id) {
        const row = await this.clockAttendanceRepository.findOne({ where: { id } });
        return row ? this.attachName(row) : null;
    }
    async findForEmployee(employeeId, options) {
        (0, query_attendance_dto_1.assertValidAttendanceQuery)(options);
        const findOptions = {
            where: { userId: employeeId, ...this.buildTimestampWhere(options) },
            order: { timestamp: 'DESC', id: 'DESC' },
        };
        if (options?.limit) {
            findOptions.take = options.limit;
            findOptions.skip = ((options.page ?? 1) - 1) * options.limit;
        }
        const rows = await this.clockAttendanceRepository.find(findOptions);
        return (0, attach_user_name_util_1.attachUserNames)(this.clockAttendanceRepository.manager, rows, (r) => r.userId, (r, name) => (r.employeeName = name));
    }
    // The single source of truth for "is this employee currently clocked
    // in" -- their most recent event, of any day, is a clock_in with no
    // clock_out after it. Mirrors WorkSessionService.findActive()'s role for
    // work content, but for physical presence. [v31] Also attaches employeeName
    // (core.users JOIN) since this is serialized as-is by GET /status.
    async findLastEvent(employeeId) {
        const row = await this.clockAttendanceRepository.findOne({ where: { userId: employeeId }, order: { timestamp: 'DESC' } });
        return row ? this.attachName(row) : null;
    }
    async isCurrentlyClockedIn(employeeId) {
        const last = await this.findLastEvent(employeeId);
        return last?.clockType === 'clock_in';
    }
    // [Job Check-in prerequisite] "must NOT be able to Check In to a job
    // unless they currently have an active Employee Attendance clock-in for
    // the same day." Stricter than isCurrentlyClockedIn above: a forgotten
    // clock-out from a PREVIOUS day must not silently satisfy today's job
    // check-in, so the last clock-in's own timestamp must fall on today's
    // Bangkok-local calendar day too.
    async isCurrentlyClockedInToday(employeeId) {
        const last = await this.findLastEvent(employeeId);
        if (!last || last.clockType !== 'clock_in')
            return false;
        return (0, bangkok_time_util_1.toBangkokDateKey)(last.timestamp) === (0, bangkok_time_util_1.toBangkokDateKey)(new Date());
    }
    // [Actor-trust fix] employeeId/createdBy are resolved server-side by the
    // controller (from the authenticated caller's own hr.team_members row)
    // and passed in explicitly -- never read off `dto` anymore, since
    // CreateClockEventDto no longer carries them at all. [One user column per
    // person link, pass 2 -- v31] employeeName is no longer accepted here
    // either: hr.clock_attendance.employee_name is dropped, so there is
    // nothing left to pass in to write; the returned row's employeeName is
    // filled in afterward via attachName() (a JOIN), not threaded through.
    async clockIn(employeeId, createdBy, dto) {
        if (await this.isCurrentlyClockedIn(employeeId)) {
            throw new common_1.ConflictException(`employee ${employeeId} is already clocked in; clock out first`);
        }
        const now = new Date();
        const schedule = await this.workingScheduleService.findAsOf(employeeId, (0, bangkok_time_util_1.toBangkokDateKey)(now));
        let lateMinutes = null;
        if (schedule?.startTime) {
            const scheduledStart = (0, bangkok_time_util_1.combineDateWithBangkokTime)(now, schedule.startTime);
            lateMinutes = Math.max(0, Math.round(((now.getTime() - scheduledStart.getTime()) / 60000) * 100) / 100);
        }
        const entity = this.clockAttendanceRepository.create({
            userId: createdBy,
            clockType: 'clock_in',
            timestamp: now,
            workingScheduleId: schedule?.id ?? null,
            lateMinutes: lateMinutes?.toString() ?? null,
            selfieStorageKey: dto.selfieStorageKey ?? null,
            latitude: dto.latitude?.toString() ?? null,
            longitude: dto.longitude?.toString() ?? null,
            accuracy: dto.accuracy?.toString() ?? null,
            notes: dto.notes ?? null,
            createdBy,
        });
        let saved;
        try {
            saved = await this.clockAttendanceRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        // [Fix check-in/check-out audit findings] `schedule` already resolved
        // just above for lateMinutes, same Bangkok date -- passed straight
        // through rather than making refreshDailyAttendanceRecord look it up
        // again.
        await this.refreshDailyAttendanceRecord(employeeId, now, createdBy, schedule);
        return this.attachName(saved);
    }
    // [Clock Out vs open Work Session -- intended lifecycle] "Employee
    // Attendance -> Job Check-in -> Work Session -> Job Check-out -> Employee
    // Clock Out." Checked FIRST, before either the same-day-manual or the
    // forgotten-checkout branch below -- so an employee who still has an
    // open Job Work Session (any day; a forgotten-checkout scenario can't
    // "skip past" an open session either) is rejected outright, with neither
    // Attendance nor the Work Session touched. This intentionally does not
    // distinguish "session opened today" from "a stale open session from a
    // previous day" -- either way, the technician must Check Out of the job
    // before Employee Attendance can close, matching "Do NOT confuse
    // Employee Attendance with Job Work Session" and "Do not automatically
    // close an open Job Work Session."
    async assertNoOpenWorkSession(employeeId) {
        const openSession = await this.workSessionRepository.findOne({ where: { teamMemberId: employeeId, checkOutAt: (0, typeorm_2.IsNull)() } });
        if (openSession) {
            throw new common_1.ConflictException(`employee ${employeeId} still has an open Job Work Session (${openSession.id}); check out of the active job first before clocking out of Employee Attendance`);
        }
    }
    async clockOut(employeeId, createdBy, dto) {
        await this.assertNoOpenWorkSession(employeeId);
        if (await this.isCurrentlyClockedInToday(employeeId)) {
            // [B4] Re-fetched rather than threaded through isCurrentlyClockedInToday's
            // boolean -- writeClockOutEvent now needs this clock-in's own
            // timestamp to compute "hours worked THIS session" for overtime.
            const todayClockIn = await this.findLastEvent(employeeId);
            const now = new Date();
            // [Fix check-in/check-out audit findings] Minimum-duration guard --
            // real data showed a clock-out 30 MILLISECONDS after its paired
            // clock-in (Kittipong Suwanchai), a clear accidental-double-tap
            // pattern, not a genuine short workday segment; this is also the
            // direct enabler of the multi-segment-day OT bug (Fix 2) -- more
            // segments in a day means more chances for the day's real total to
            // diverge from any one segment. Threshold chosen: 60 seconds -- no
            // existing pattern in this codebase suggested a different one; a
            // real workday segment, however short, is never genuinely under a
            // minute, and this is short enough to never block a real quick
            // errand. There's no "cancel clock-in" endpoint anywhere in this
            // service (hr.clock_attendance is append-only -- an event, once
            // written, can't be un-written), so the error message's own guidance
            // is the only real resolution path: wait it out, then clock out for
            // real. Applied only to this real, live "employee just clocked out"
            // attempt -- never to autoCloseForgottenCheckout() below, whose
            // synthetic checkout is the employee's own configured schedule end
            // time on an earlier day, not a live human action to guide.
            const secondsSinceClockIn = (now.getTime() - todayClockIn.timestamp.getTime()) / 1000;
            if (secondsSinceClockIn < 60) {
                throw new common_1.ConflictException(`You clocked in ${Math.round(secondsSinceClockIn)} second(s) ago -- if this was an accidental double-tap, wait a moment and try clocking out again; a real workday can't be recorded as under a minute.`);
            }
            return this.writeClockOutEvent(employeeId, createdBy, now, todayClockIn.timestamp, 'manual', {
                selfieStorageKey: dto.selfieStorageKey,
                latitude: dto.latitude,
                longitude: dto.longitude,
                accuracy: dto.accuracy,
                notes: dto.notes ?? null,
            });
        }
        // [Forgot-to-clock-out handling] Not clocked in today. If the
        // employee's last event is an older OPEN clock-in (any earlier
        // Bangkok-local day -- possibly several days ago if the system simply
        // wasn't used in between), pressing "Clock-out" now almost certainly
        // means "I forgot to close that day," not "check me out today" --
        // there is no today's clock-in to close in the first place. Auto-close
        // the ORIGINAL day using ITS OWN configured standard end time, never
        // "now": this keeps the attendance date pinned to the original
        // clock-in's own day (never attached to today), never fabricates a
        // record for any day in between, and leaves today completely
        // untouched -- the employee still presses Clock-in separately for
        // today afterward. Anything else (no open clock-in at all) is a
        // genuine "not clocked in" error, unchanged from before.
        const last = await this.findLastEvent(employeeId);
        if (!last || last.clockType !== 'clock_in') {
            throw new common_1.ConflictException(`employee ${employeeId} is not currently clocked in for today; clock in first`);
        }
        return this.autoCloseForgottenCheckout(last, createdBy);
    }
    // Closes a stale open clock-in (from a previous Bangkok-local day) at
    // that day's own configured standard end time. Throws rather than
    // guessing a default if no working schedule is configured for that
    // employee as of that date -- "do NOT hardcode 17:00 if the system
    // already has configurable working hours" cuts both ways: if it
    // doesn't have one configured for this employee/date, this must fail
    // loudly, not silently assume a time.
    async autoCloseForgottenCheckout(staleClockIn, actorId) {
        const staleDateKey = (0, bangkok_time_util_1.toBangkokDateKey)(staleClockIn.timestamp);
        const schedule = await this.workingScheduleService.findAsOf(staleClockIn.employeeId, staleDateKey);
        if (!schedule?.endTime) {
            throw new common_1.ConflictException(`Cannot auto-close employee ${staleClockIn.employeeId}'s forgotten checkout from ${staleDateKey}: no working schedule with a configured end time exists for that date`);
        }
        const standardEndTime = (0, bangkok_time_util_1.combineDateWithBangkokTime)(staleClockIn.timestamp, schedule.endTime);
        return this.writeClockOutEvent(staleClockIn.employeeId, actorId, standardEndTime, staleClockIn.timestamp, 'auto_adjusted', {
            notes: `Auto-adjusted checkout: employee did not clock out on ${staleDateKey}; automatically closed at that day's standard end time (${schedule.endTime}).`,
        });
    }
    // [Fix check-in/check-out audit findings] Public entry point for
    // AutoCloseSessionsTask to call into, after it cron-closes a stale Work
    // Session for this same employee/day -- resolves the asymmetry the audit
    // found: a cron-closed Work Session used to leave this employee's
    // Employee Attendance clock-in open indefinitely, until their own next
    // real clock-out, however many days later. Reuses
    // autoCloseForgottenCheckout()'s existing logic rather than duplicating
    // it -- this is a thin, precisely-scoped wrapper, not a reimplementation.
    //
    // Scoped to "same employee, SAME stale day" deliberately, not "whatever
    // this employee's current open clock-in is" -- an employee genuinely
    // still clocked in TODAY, with an unrelated older stale Work Session
    // from a different day, must not have their live attendance closed by a
    // job meant for the older, actually-stale case. Returns null (a no-op,
    // not an error) whenever there's nothing stale-and-matching to close:
    // no open clock-in at all, or an open clock-in that belongs to a
    // different (e.g. current, live) day than `staleDateKey`.
    async closeStaleAttendanceForDateIfOpen(employeeId, staleDateKey, actorId) {
        const last = await this.findLastEvent(employeeId);
        if (!last || last.clockType !== 'clock_in')
            return null;
        if ((0, bangkok_time_util_1.toBangkokDateKey)(last.timestamp) !== staleDateKey)
            return null;
        return this.autoCloseForgottenCheckout(last, actorId);
    }
    // Shared by a real manual checkout (timestamp = now) and an
    // auto-adjusted one (timestamp = a past day's standard end time) --
    // both write exactly the same shape of event and refresh the SAME
    // day's summary (toBangkokDateKey(checkoutTimestamp) resolves to
    // whichever day checkoutTimestamp actually falls on, today or a stale
    // one), just with a different checkout_type tag and no fabricated
    // photo/GPS evidence for an auto-adjusted one (evidence submitted with
    // TODAY's request describes where the employee is today, not where
    // they were at the stale day's actual end time).
    async writeClockOutEvent(employeeId, createdBy, checkoutTimestamp, clockInTimestamp, checkoutType, evidence) {
        const dateKey = (0, bangkok_time_util_1.toBangkokDateKey)(checkoutTimestamp);
        const schedule = await this.workingScheduleService.findAsOf(employeeId, dateKey);
        // [B4] earlyDepartureMinutes stays exactly as before -- computed
        // against the schedule directly, not against "was this the last
        // segment of the day" (see schema.sql's comment on hr.clock_attendance
        // for why: a mid-day clock-out for e.g. lunch will also show as "early
        // departure" relative to end-of-shift; the daily summary reconciles
        // this using the day's actual last clock-out). "Early" is still a
        // schedule concept, not an overtime one -- untouched by B4.
        //
        // [Fix attendance/payroll OT + real work schedule, this task] B4
        // replaced an earlier schedule-based overtime rule with a flat
        // "beyond REGULAR_HOURS_PER_DAY in THIS clock-in-to-clock-out segment"
        // threshold -- reversed here, the same way `v103` already reversed it
        // for TechnicianReportService.computeHoursAndOvertime(): compares
        // against this employee's real, per-employee, effective-dated
        // hr.working_schedules.hoursPerDay (the `schedule` already resolved
        // above for earlyDepartureMinutes -- no second lookup) instead of the
        // flat constant. Falls back to REGULAR_HOURS_PER_DAY only when no
        // schedule row resolves for this employee/date (a degraded-input
        // guard, not a reintroduced default policy -- every current real
        // employee has one). For an auto-adjusted checkout, checkoutTimestamp
        // is the scheduled end time, not a real observed duration -- still
        // computed the same way (no special-casing), since "how long were
        // they clocked in" is exactly as real a question for an auto-closed
        // day as a manual one.
        let earlyDepartureMinutes = null;
        if (schedule?.endTime) {
            const scheduledEnd = (0, bangkok_time_util_1.combineDateWithBangkokTime)(checkoutTimestamp, schedule.endTime);
            const diffMinutes = Math.round(((checkoutTimestamp.getTime() - scheduledEnd.getTime()) / 60000) * 100) / 100;
            if (diffMinutes < 0)
                earlyDepartureMinutes = Math.abs(diffMinutes);
        }
        const standardHoursForThatDay = schedule?.hoursPerDay ? Number(schedule.hoursPerDay) : overtime_constant_1.REGULAR_HOURS_PER_DAY;
        const hoursThisSegment = Math.max(0, (checkoutTimestamp.getTime() - clockInTimestamp.getTime()) / 3_600_000);
        const overtimeMinutesValue = Math.max(0, Math.round((hoursThisSegment - standardHoursForThatDay) * 60 * 100) / 100);
        const overtimeMinutes = overtimeMinutesValue > 0 ? overtimeMinutesValue : null;
        const entity = this.clockAttendanceRepository.create({
            userId: createdBy,
            clockType: 'clock_out',
            timestamp: checkoutTimestamp,
            workingScheduleId: schedule?.id ?? null,
            checkoutType,
            earlyDepartureMinutes: earlyDepartureMinutes?.toString() ?? null,
            overtimeMinutes: overtimeMinutes?.toString() ?? null,
            selfieStorageKey: evidence.selfieStorageKey ?? null,
            latitude: evidence.latitude?.toString() ?? null,
            longitude: evidence.longitude?.toString() ?? null,
            accuracy: evidence.accuracy?.toString() ?? null,
            notes: evidence.notes ?? null,
            createdBy,
        });
        let saved;
        try {
            saved = await this.clockAttendanceRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        // [Fix check-in/check-out audit findings] `schedule` already resolved
        // just above for earlyDepartureMinutes/standardHoursForThatDay, same
        // Bangkok date -- passed straight through, no second lookup.
        await this.refreshDailyAttendanceRecord(employeeId, checkoutTimestamp, createdBy, schedule);
        return this.attachName(saved);
    }
    // Recomputes today's hr.attendance_records row from every
    // hr.clock_attendance event recorded so far for that Bangkok-local
    // calendar day -- the derived daily summary, not an independent write.
    // Upserted (not appended) since it's explicitly a cache, unlike the log
    // it's built from.
    async refreshDailyAttendanceRecord(employeeId, instant, actorId, schedule) {
        const dateKey = (0, bangkok_time_util_1.toBangkokDateKey)(instant);
        const { start, end } = (0, bangkok_time_util_1.bangkokDateBounds)(dateKey);
        const events = await this.clockAttendanceRepository
            .createQueryBuilder('ca')
            .where('ca.user_id = :employeeId', { employeeId })
            .andWhere('ca.timestamp >= :start AND ca.timestamp <= :end', { start, end })
            .orderBy('ca.timestamp', 'ASC')
            .getMany();
        const clockIns = events.filter((e) => e.clockType === 'clock_in');
        const clockOuts = events.filter((e) => e.clockType === 'clock_out');
        const firstIn = clockIns[0] ?? null;
        // [Bug fix] Was `clockOuts[clockOuts.length - 1]` -- the day's raw
        // last clock-out regardless of whether it actually comes AFTER
        // firstIn. A clock-out event with no same-day clock-in before it
        // (e.g. a stale clock-in from a PREVIOUS day being checked out today
        // -- exactly what the clockOut() fix above now prevents from being
        // newly created, but couldn't retroactively undo for data already
        // written before this fix) sits chronologically earlier than a
        // legitimate later clock-in, and picking it as "lastOut" produced
        // check_out_at < check_in_at, violating
        // chk_attendance_checkout_after_checkin on the very next refresh.
        // Only a clock-out that's actually after firstIn can be paired with
        // it; ignoring any orphaned earlier ones is exactly "rebuild the
        // summary from today's actual events," not from a global min/max that
        // assumes the day already alternates cleanly.
        const outsAfterFirstIn = firstIn ? clockOuts.filter((o) => o.timestamp > firstIn.timestamp) : [];
        const lastOut = outsAfterFirstIn.length ? outsAfterFirstIn[outsAfterFirstIn.length - 1] : null;
        // [Bug fix] Was `firstIn && Number(firstIn.lateMinutes ?? 0) > 0 ? 'late' : 'present'`
        // -- when firstIn is null (no clock-in event inside today's own date
        // bounds), `firstIn && ...` short-circuits to the falsy `null`, which
        // the ternary's `:` branch treated the SAME as "on time" and wrote
        // 'present' anyway, with check_in_at staying null -- the exact
        // violation of chk_attendance_checkin_required_when_present. With the
        // clockOut() fix above, firstIn should never actually be null when
        // this runs (a checkout is now only reachable when today's own
        // clock-in already exists in the very events list this function
        // re-queries) -- 'absent' here is a defensive fallback only,
        // deliberately one of the statuses the constraint allows a NULL
        // check_in_at for, never 'present'/'late'/'half_day'.
        const status = firstIn ? (Number(firstIn.lateMinutes ?? 0) > 0 ? 'late' : 'present') : 'absent';
        // [Fix check-in/check-out audit findings] Was `lastOut?.overtimeMinutes`
        // -- the most recently closed SEGMENT's own overtime, not the day's
        // real total across every segment (confirmed live, real data: Kittipong
        // Suwanchai 2026-09-21, Somchai Jaidee's own auto-close day, both had a
        // day-total hours_worked over 8h but a last segment under 8h, so this
        // stored a wrong 0.00). Recomputed here from firstIn/lastOut instead --
        // the exact same pair this function already derives correctly above
        // (spanning every segment, not just the last) -- against the real
        // per-employee `schedule.hoursPerDay` (falling back to
        // REGULAR_HOURS_PER_DAY only when no schedule resolves, same
        // degraded-input guard `v103`/`v104` already established).
        // `hoursWorkedForTheDay` replicates hr.attendance_records.hours_worked's
        // own GENERATED definition exactly (EXTRACT(epoch FROM (check_out_at -
        // check_in_at)) / 3600.0) -- can't read the generated column back
        // inside this same upsert (Postgres computes it only after the write
        // lands, and this value is needed to compute overtimeHours for that
        // very upsert), so it's replicated here rather than round-tripped.
        // [Per-segment overtime_minutes, hr.clock_attendance] Deliberately left
        // untouched on every individual clock-out event (append-only regardless
        // -- see writeClockOutEvent()) -- checked, not assumed cosmetic: still
        // read and displayed per-event in AttendancePage.tsx's drill-down view
        // ("X min OT" per clock-out row), so it stays a real historical
        // per-segment artifact. Only the DAILY SUMMARY's own overtime_hours
        // (this function, read by payroll) changes to a day-total computation.
        const standardHoursForThatDay = schedule?.hoursPerDay ? Number(schedule.hoursPerDay) : overtime_constant_1.REGULAR_HOURS_PER_DAY;
        const hoursWorkedForTheDay = firstIn && lastOut ? Math.max(0, (lastOut.timestamp.getTime() - firstIn.timestamp.getTime()) / 3_600_000) : 0;
        const overtimeHours = firstIn && lastOut ? Math.max(0, hoursWorkedForTheDay - standardHoursForThatDay) : 0;
        // [Investigated for req #2/#11 "worked hours ... recalculated
        // correctly"] hr.attendance_records.hours_worked is a Postgres
        // GENERATED ALWAYS AS (EXTRACT(EPOCH FROM (check_out_at - check_in_at))
        // / 3600.0) STORED column (schema.sql ~line 1218) -- Postgres computes
        // and stores it itself from check_in_at/check_out_at on every write, so
        // it must never be included in this upsert (attempting to write it
        // directly is a hard Postgres error: "cannot insert a non-DEFAULT value
        // into column"). Leaving it out, as before, is correct: checkInAt/
        // checkOutAt above ARE "worked hours recalculated correctly" for both a
        // manual and an auto_adjusted checkout -- the database recomputes
        // hours_worked from them automatically the moment this upsert lands.
        await this.attendanceRecordRepository.upsert({
            employeeId,
            date: dateKey,
            status,
            checkInAt: firstIn?.timestamp ?? null,
            checkOutAt: lastOut?.timestamp ?? null,
            overtimeHours: overtimeHours.toString(),
            createdBy: actorId,
        }, ['employeeId', 'date']);
    }
};
exports.ClockAttendanceService = ClockAttendanceService;
exports.ClockAttendanceService = ClockAttendanceService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(clock_attendance_entity_1.ClockAttendance)),
    __param(1, (0, typeorm_1.InjectRepository)(attendance_record_entity_1.AttendanceRecord)),
    __param(2, (0, typeorm_1.InjectRepository)(work_session_entity_1.WorkSession)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        working_schedules_service_1.WorkingScheduleService])
], ClockAttendanceService);
