"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toBangkokDateKey = toBangkokDateKey;
exports.bangkokDateBounds = bangkokDateBounds;
exports.combineDateWithBangkokTime = combineDateWithBangkokTime;
// This app's demo data and target company context use Thailand time
// (+07:00, no DST). hr.working_schedules' start_time/end_time are plain
// `time` values with no timezone of their own -- interpreting them requires
// picking SOME fixed offset to combine with a calendar date, and this
// codebase has no per-organization timezone setting (DATABASE_V3.md §33.5
// flags this as a gap: multi-timezone deployments would need a real
// IANA-timezone-aware config instead of this constant).
const BANGKOK_OFFSET = '+07:00';
// The Bangkok-local calendar date (YYYY-MM-DD) that an instant falls on.
function toBangkokDateKey(instant) {
    const shifted = new Date(instant.getTime() + 7 * 60 * 60000);
    return shifted.toISOString().slice(0, 10);
}
// The UTC instant range covering an entire Bangkok-local calendar day.
function bangkokDateBounds(dateKey) {
    return {
        start: new Date(`${dateKey}T00:00:00${BANGKOK_OFFSET}`),
        end: new Date(`${dateKey}T23:59:59.999${BANGKOK_OFFSET}`),
    };
}
// Combines the Bangkok-local calendar date `instant` falls on with a plain
// `HH:mm` / `HH:mm:ss` time-of-day, both interpreted in the fixed +07:00
// offset -- used to turn a working_schedules.start_time/end_time into a
// real instant comparable against a clock_attendance event's timestamp.
function combineDateWithBangkokTime(instant, timeOfDay) {
    const dateKey = toBangkokDateKey(instant);
    const normalized = timeOfDay.length === 5 ? `${timeOfDay}:00` : timeOfDay;
    return new Date(`${dateKey}T${normalized}${BANGKOK_OFFSET}`);
}
