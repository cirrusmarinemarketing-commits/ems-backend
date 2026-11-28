import { IsDateString, IsUUID, Matches } from 'class-validator';

// claude_prompt.txt (v111 -- Phase 2 Implementation: Backend Pending
// Checkout Resolution): deliberately minimal -- only the client-generated
// idempotency key (same role as SubmitAttendanceEventDto's own field) and
// one confirmation hint naming which pending work date the client believes
// it is resolving. `workDate` is never trusted as authoritative -- the
// server independently recomputes the oldest pending work date itself and
// rejects the request if this does not match (v109 decision #5).
//
// No GPS, selfie, notes, identity, device, timestamp, window, or
// attendance-calculation field is accepted here -- v111's own API section
// explicitly excludes them for this endpoint, unlike
// SubmitAttendanceEventDto's optional metadata fields. The global
// ValidationPipe's `whitelist: true`/`forbidNonWhitelisted: true`
// (main.ts, unchanged) rejects any other request body field outright
// before this DTO's own validators even run.
export class ResolvePendingCheckoutDto {
  @IsUUID()
  clientRequestId: string;

  // claude_prompt.txt (v112 finding A -- v113 Correction A): a bare
  // `@IsDateString()` delegates to `validator`'s `isISO8601`, which (with
  // no `strict` option) accepts far more than a bare 'YYYY-MM-DD' --
  // full datetimes, timezone offsets, ISO week-dates (`2026-W44-3`), and
  // ordinal dates (`2026-305`) all pass, and calendar-invalid dates like
  // `2026-02-30` are never checked unless `strict: true` is passed. Two
  // decorators are required together, each catching what the other
  // cannot:
  //   - `@Matches(...)` enforces the exact four-digit-year/two-digit-
  //     month/two-digit-day SHAPE -- rejects any datetime suffix,
  //     timezone offset, week-date, or ordinal date outright, since none
  //     of those match this anchored pattern at all. It cannot by itself
  //     distinguish a valid from an invalid day-of-month combination
  //     (e.g. it accepts "30" as a day unconditionally, so `2026-02-30`
  //     still matches the regex).
  //   - `@IsDateString({ strict: true })` is what actually calls
  //     `isValidDate()` (real calendar-date validity, including leap-year
  //     correctness for Feb 29) -- this is the one check that correctly
  //     distinguishes `2028-02-29` (valid) from `2027-02-29` (invalid),
  //     which no amount of additional regex alone could express.
  // Both must pass; neither alone is sufficient.
  @Matches(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, {
    message: 'workDate must be a date string in YYYY-MM-DD format',
  })
  @IsDateString({ strict: true })
  workDate: string;
}
