// Pure, DB-free implementation of claude_prompt.txt §3 (the per-scan rules).
// Nothing here touches a repository or the network -- the service layer
// (device-scans.service.ts) loads rows, calls these functions, and writes
// the results back inside its own transaction. Keeping the rules pure makes
// every case in claude_prompt.txt's "Checks" §3 table directly unit-testable
// with plain fixtures, no mocked repository needed at all.
import { toBangkokDateKey } from '../../common/bangkok-time.util';

export type WindowKind = 'in' | 'lunch' | 'out';

export interface WindowDef {
  code: string;
  kind: WindowKind;
  fromMinutes: number; // minutes since midnight, inclusive
  untilMinutes: number; // minutes since midnight, exclusive
  referenceMinutes: number | null;
  graceMinutes: number;
}

// Accepts the "HH:mm" or "HH:mm:ss" strings TypeORM's `time` column type and
// the seed data both use.
export function timeStringToMinutes(time: string): number {
  const [h, m] = time.split(':');
  return Number(h) * 60 + Number(m);
}

// The scan's own local clock reading, Bangkok time, truncated to the minute
// -- rule 4 ("compare the scan time truncated to the minute") applies to
// every use of time-of-day in this file, not just lateness, since
// getUTCHours/getUTCMinutes on the +7h-shifted instant already discards
// seconds.
function bangkokMinutesOfDay(scannedAt: Date): number {
  const shifted = new Date(scannedAt.getTime() + 7 * 60 * 60000);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

// Rule 1: work_date is the calendar date of (scanned_at minus the earliest
// from_time among the windows). Independent of which window (if any) the
// scan itself falls in -- computed from the window TABLE's own earliest
// from_time, not from the matched window.
export function computeWorkDate(scannedAt: Date, windows: WindowDef[]): string {
  const earliestFromMinutes = Math.min(...windows.map((w) => w.fromMinutes));
  const shifted = new Date(scannedAt.getTime() - earliestFromMinutes * 60000);
  return toBangkokDateKey(shifted);
}

// Rule 2: the window whose fromMinutes <= time-of-day < untilMinutes, time-
// of-day measured on the scan's own actual calendar day (not shifted the
// way work_date is) -- so a scan between 23:00 and 02:00 matches nothing,
// on every calendar day, regardless of which work_date it is attributed to.
export function findWindow(windows: WindowDef[], scannedAt: Date): WindowDef | null {
  const minutesOfDay = bangkokMinutesOfDay(scannedAt);
  return windows.find((w) => minutesOfDay >= w.fromMinutes && minutesOfDay < w.untilMinutes) ?? null;
}

// Rule 4, `in` windows only. late_minutes is always measured from the
// reference time itself (never from reference + grace) -- grace only moves
// the THRESHOLD for whether the scan counts as late at all.
export function computeLateMinutes(window: WindowDef, scannedAt: Date): number | null {
  if (window.kind !== 'in' || window.referenceMinutes === null) return null;
  const minutesOfDay = bangkokMinutesOfDay(scannedAt);
  const threshold = window.referenceMinutes + window.graceMinutes;
  return minutesOfDay > threshold ? minutesOfDay - window.referenceMinutes : null;
}

// Rule 4, `out` windows only. Mirrors computeLateMinutes: measured from the
// reference time itself, grace only moves the threshold.
export function computeEarlyLeaveMinutes(window: WindowDef, scannedAt: Date): number | null {
  if (window.kind !== 'out' || window.referenceMinutes === null) return null;
  const minutesOfDay = bangkokMinutesOfDay(scannedAt);
  const threshold = window.referenceMinutes - window.graceMinutes;
  return minutesOfDay < threshold ? window.referenceMinutes - minutesOfDay : null;
}

export interface ScanForCountedRecompute {
  id: string;
  scannedAt: Date;
}

// Rule 3: within one (device_user_code, work_date, window_code) group, only
// the earliest scannedAt counts; every later one is `duplicate_in_window`.
// Re-running this over the full current group (not just the new row) is
// what makes an out-of-order late arrival correct automatically: whichever
// row is earliest after the insert wins, even if it was stored second.
// Callers must only pass rows that already have a non-null windowCode --
// outside_window rows never enter a group (rule 2 fixes their outcome
// directly, with no "first wins" contest).
export function recomputeGroupCounted<T extends ScanForCountedRecompute>(
  rows: readonly T[],
): { id: string; counted: boolean; reason: 'duplicate_in_window' | null }[] {
  const sorted = [...rows].sort((a, b) => a.scannedAt.getTime() - b.scannedAt.getTime());
  return sorted.map((row, index) => ({
    id: row.id,
    counted: index === 0,
    reason: index === 0 ? null : ('duplicate_in_window' as const),
  }));
}

export interface ScanForFlagRecompute {
  id: string;
  scannedAt: Date;
  windowKind: WindowKind | null;
}

// Rule 5: only the earliest scan of a user's work date can carry the flag
// (every other row's flag is null, including an earlier row that lost the
// "earliest" spot after a still-earlier one arrived). Pass every row for
// the (device_user_code, work_date) group, across every window.
export function computeFlagForWorkDate<T extends ScanForFlagRecompute>(
  rows: readonly T[],
): { id: string; flag: 'first_scan_not_in_entry_window' | null }[] {
  const sorted = [...rows].sort((a, b) => a.scannedAt.getTime() - b.scannedAt.getTime());
  return sorted.map((row, index) => {
    if (index !== 0) return { id: row.id, flag: null };
    const flagged = row.windowKind === null || row.windowKind !== 'in';
    return { id: row.id, flag: flagged ? ('first_scan_not_in_entry_window' as const) : null };
  });
}
