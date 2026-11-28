"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REGULAR_HOURS_PER_DAY = void 0;
// [Technician report simplification, B4] "Hours beyond 8 in a single
// session/day count as overtime" -- hardcoded for now, one named constant
// so it's easy to find and change later. Originally shared by BOTH
// TechnicianReportService.computeHoursAndOvertime() and
// ClockAttendanceService.writeClockOutEvent(), replacing an earlier
// schedule-based rule (actual end time vs. the employee's configured
// hr.working_schedules end time, via WorkingScheduleService) for both.
//
// [Fix Hours/OT display + real work schedule] TechnicianReportService no
// longer uses this as its primary source -- it now reads the employee's
// real, per-employee, effective-dated hr.working_schedules.hoursPerDay via
// WorkingScheduleService.findAsOf() instead (this constant is now only a
// last-resort fallback there, for a technicianId with no resolvable
// schedule row -- see that function's own comment). Confirmed live: real
// schedules exist for every current real employee, mostly 8h/day but not
// uniformly (one real part-time employee is configured at 4h/day) -- so
// the flat threshold this constant provided was a genuine, real divergence
// for reports, not just a theoretical one.
//
// [Fix attendance/payroll OT + real work schedule] The divergence flagged
// immediately above is now closed: ClockAttendanceService.writeClockOutEvent()
// (hr.attendance_records' own overtime_hours, which payroll's period
// calculation sums directly -- payroll-periods.service.ts) also reads the
// employee's real hr.working_schedules.hoursPerDay now, the same
// findAsOf()-resolved `schedule` it already fetched for earlyDepartureMinutes
// -- no second lookup added. This constant is now a last-resort fallback in
// BOTH consumers, never the primary source in either. This fix is
// deliberately forward-only -- it changes behavior for clock-outs from this
// point forward only; no existing hr.attendance_records/hr.clock_attendance
// row was touched (see PROGRESS_LOG.md for the historical-impact
// investigation and why no backfill was done here).
//
// Schedule-based numbers elsewhere (lateMinutes on clock-in,
// earlyDepartureMinutes on clock-out) are a different concept -- "were they
// on time relative to their own schedule" -- and are untouched by this.
exports.REGULAR_HOURS_PER_DAY = 8;
