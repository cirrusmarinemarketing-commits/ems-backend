import { IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

// Shared shape for both check-in and check-out -- which action it records
// is determined by which endpoint it's posted to
// (POST /attendance/clock/check-in vs /check-out), not a field on the body.
// `timestamp` is deliberately absent: every event is stamped `now()` by the
// server (a real, server-trusted attendance log can't take a client-supplied
// time).
//
// [Actor-trust fix] employeeId/employeeName/createdBy used to be
// client-supplied fields here -- any authenticated caller could clock in/
// out AS SOMEONE ELSE simply by naming a different employeeId in the body
// (v82's audit flagged this, unfixed at the time). Removed entirely, not
// kept-but-ignored: ClockAttendanceController now resolves all three
// server-side from the authenticated caller (hr.team_members row linked to
// req.user.id, same lookup TechnicianReportController/JobPartController
// already use) and passes them into ClockAttendanceService.clockIn()/
// clockOut() as explicit parameters, not as part of this DTO. Confirmed
// live (grep across ems-frontend) that no existing UI flow ever clocks in/
// out on another employee's behalf -- MyWorkPage.tsx's AttendanceClockCard
// is the only caller, and it always passes the current user's own
// hr.team_members id. Chose the simple "always self" design over an
// optional permission-gated override field for exactly that reason: there
// is no real "office admin corrects a missed punch on someone else's
// behalf" flow anywhere in this codebase today to preserve, so adding an
// override would be speculative surface with nothing exercising it. If
// that need arises later it should be a new, explicit, separately-audited
// capability -- not a body field silently trusted by default.
export class CreateClockEventDto {
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  accuracy?: number;

  @IsOptional()
  @IsString()
  selfieStorageKey?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
