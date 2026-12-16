// This app's demo data and target company context use Thailand time
// (+07:00, no DST). hr.working_schedules' start_time/end_time are plain
// `time` values with no timezone of their own -- interpreting them requires
// picking SOME fixed offset to combine with a calendar date, and this
// codebase has no per-organization timezone setting (DATABASE_V3.md §33.5
// flags this as a gap: multi-timezone deployments would need a real
// IANA-timezone-aware config instead of this constant).
const BANGKOK_OFFSET = '+07:00';

// The Bangkok-local calendar date (YYYY-MM-DD) that an instant falls on.
export function toBangkokDateKey(instant: Date): string {
  const shifted = new Date(instant.getTime() + 7 * 60 * 60000);
  return shifted.toISOString().slice(0, 10);
}

// The UTC instant range covering an entire Bangkok-local calendar day.
export function bangkokDateBounds(dateKey: string): { start: Date; end: Date } {
  return {
    start: new Date(`${dateKey}T00:00:00${BANGKOK_OFFSET}`),
    end: new Date(`${dateKey}T23:59:59.999${BANGKOK_OFFSET}`),
  };
}

// Combines the Bangkok-local calendar date `instant` falls on with a plain
// `HH:mm` / `HH:mm:ss` time-of-day, both interpreted in the fixed +07:00
// offset -- used to turn a working_schedules.start_time/end_time into a
// real instant comparable against a clock_attendance event's timestamp.
export function combineDateWithBangkokTime(instant: Date, timeOfDay: string): Date {
  const dateKey = toBangkokDateKey(instant);
  const normalized = timeOfDay.length === 5 ? `${timeOfDay}:00` : timeOfDay;
  return new Date(`${dateKey}T${normalized}${BANGKOK_OFFSET}`);
}

// [Implement Office Daily Report enhancements, claude_prompt.txt] A
// `YYYY-MM-DD` date key is already a pure calendar date with no time-of-day
// or timezone left to resolve -- genuinely validating it (rather than only
// checking the `\d{4}-\d{2}-\d{2}` shape, which "2026-02-30" also matches)
// means confirming it round-trips through `Date.UTC` unchanged. JS's `Date`
// silently rolls an out-of-range day/month over into the next one
// (`new Date(Date.UTC(2026, 1, 30))` becomes March 2, not an error), so a
// shape-only check would let a bad date key silently become a DIFFERENT
// real date instead of being rejected.
export function isValidBangkokDateKey(dateKey: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const [year, month, day] = dateKey.split('-').map(Number);
  const roundTripped = new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
  return roundTripped === dateKey;
}

// Calendar-day difference between two `YYYY-MM-DD` Bangkok date keys
// (`toKey` minus `fromKey`): positive when `toKey` is later, negative when
// earlier. Computed off each key's own UTC midnight -- date keys are
// already pure calendar dates, so no +07:00 offset needs to be
// reintroduced here (re-parsing through `bangkokDateBounds` and diffing
// real instants would work too, but would needlessly reconvert through an
// offset this calculation never actually needs).
export function daysBetweenBangkokDateKeys(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86_400_000);
}
