# v235-R4 — Thailand Timezone Consistency Fix

## Scope

Correct the two Thailand-timezone inconsistencies confirmed in `v235-R3_timezone_migration_readiness_report.md`:
1. The PDF report's "Generated:" line rendered in UTC (`toISOString()`), unlabeled, instead of Asia/Bangkok.
2. `settings.timezone` was stored and nominally API-visible, but had zero effect on any application behavior, and the system's fixed-timezone policy (Asia/Bangkok, not user-configurable) was not actively enforced anywhere.

The system timezone is permanently `Asia/Bangkok` and is explicitly not user-configurable, per this task's own instruction. No alert interval, scheduling policy, or episode semantics were changed. No migration file was created or modified. No Git operation was performed.

## Exact files inspected

- `apps/ems-api/src/modules/inventory/low-stock-alerts/low-stock-alert-report.service.ts` (the one place rendering a human-facing timestamp)
- `apps/ems-api/src/modules/inventory/low-stock-alerts/low-stock-alerts.service.ts` (re-confirmed scheduling arithmetic is duration-based/timezone-invariant and untouched)
- `apps/ems-api/src/modules/inventory/low-stock-alerts/low-stock-alert.scheduler.ts` (re-confirmed `@Cron(EVERY_MINUTE)` cadence untouched)
- `apps/ems-api/src/modules/inventory/low-stock-alerts/entities/low-stock-alert-settings.entity.ts` (the `timezone` column definition)
- `apps/ems-api/src/modules/inventory/low-stock-alerts/dto/update-settings.dto.ts` (confirmed `timezone` was absent from this DTO before this round)
- `apps/ems-api/src/main.ts` (confirmed the global `ValidationPipe`'s exact `whitelist: true, forbidNonWhitelisted: true` configuration, which determines what happens to an unrecognized `timezone` property in a `PATCH /settings` body)
- `apps/ems-api/src/modules/inventory/low-stock-alerts/low-stock-alerts.controller.ts` (confirmed `updateSettings()` passes the whole validated DTO through unchanged; no controller change was needed)
- `docs/v235/v235-R3_timezone_migration_readiness_report.md`, `v235_implementation_report.md`, `v235_verification_report.md` (read first, per this task's own instruction, before making any change)

## Exact files created or modified

**Modified:**
- `apps/ems-api/src/modules/inventory/low-stock-alerts/low-stock-alert-report.service.ts` — added and exported `formatBangkokTimestamp()`; changed the PDF "Generated:" line to call it instead of `generatedAt.toISOString()`.
- `apps/ems-api/src/modules/inventory/low-stock-alerts/dto/update-settings.dto.ts` — added an optional `timezone` field restricted to the single literal value `'Asia/Bangkok'`.
- `apps/ems-api/src/modules/inventory/low-stock-alerts/low-stock-alert-report.service.spec.ts` — added 4 tests for `formatBangkokTimestamp()` and PDF generation with the new formatter.
- `apps/ems-api/src/modules/inventory/low-stock-alerts/dto/recipient.dto.spec.ts` — added 4 tests for the new `timezone` DTO validation.
- `apps/ems-api/src/modules/inventory/low-stock-alerts/low-stock-alerts-http.integration.spec.ts` — added 1 test confirming the real global `ValidationPipe` (not only the isolated DTO class) rejects an unsupported `timezone` value with 400.

**Created:** `docs/v235/v235-R4_timezone_consistency_report.md` (this file).

No other file was created, modified, or deleted. `low-stock-alerts.service.ts`, `low-stock-alert.scheduler.ts`, the migration file, and every other module file were left untouched.

## Changes implemented

### 1. PDF "Generated:" timestamp now renders Thailand local time, unambiguously labeled

```diff
+ export function formatBangkokTimestamp(date: Date): string {
+   const formatter = new Intl.DateTimeFormat('en-CA', {
+     timeZone: 'Asia/Bangkok',
+     year: 'numeric', month: '2-digit', day: '2-digit',
+     hour: '2-digit', minute: '2-digit', second: '2-digit',
+     hour12: false,
+   });
+   const parts = formatter.formatToParts(date);
+   const get = (type: string) => parts.find((p) => p.type === type)!.value;
+   return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')} +07:00 (Asia/Bangkok)`;
+ }
  ...
- <div class="meta">Generated: ${escapeHtml(generatedAt.toISOString())}</div>
+ <div class="meta">Generated: ${escapeHtml(formatBangkokTimestamp(generatedAt))}</div>
```

**Why `Intl.DateTimeFormat` rather than a manual `+7h` offset or a new date library**: Node's bundled ICU already supports arbitrary IANA timezones (confirmed empirically — see "Tests executed" below — before writing any code), and this avoids a new dependency entirely (consistent with this task's "do not install dependencies unless absolutely necessary" rule). Asia/Bangkok carries a fixed, DST-free `+07:00` offset for every possible date, so correctness does not depend on the input instant's calendar date.

**Why both a numeric offset and the IANA name in the label**: the task requires the displayed timestamp to be unambiguous. `+07:00` alone is unambiguous about the numeric offset but not self-evidently "Thailand" to every reader; `(Asia/Bangkok)` alone states the zone but not the offset. Both together leave no room for a reader to mistake this for UTC or any other zone.

**Scope decision — only the PDF's own timestamp was changed**: the task's "Required work" item 2 names specifically "the PDF Generated timestamp." The CSV export carries no date/time column at all (unchanged, confirmed by inspection), the email subject/body built in `low-stock-alerts.service.ts` carry no date/time text (unchanged), and `GET /logs`'s JSON `sent_at`/`created_at` fields continue to serialize through this codebase's one existing, system-wide default (`Date` → ISO-8601 UTC string via the standard NestJS/`class-transformer` pipeline) — identical to how every other module in this codebase already serializes every other timestamp field. Changing that system-wide convention for only this one feature's API responses was judged out of scope for this task (it would be a cross-cutting API-contract change affecting consumers beyond this feature, not a "Thailand timezone consistency" fix specific to low-stock alerts) and was not done.

### 2. `settings.timezone`: preserved, not removed, and now actively guarded

The task's own instruction states an explicit preference order: prefer removing the field if it can be done without breaking existing API contracts or database compatibility; only fall back to "preserve as fixed and reject other values" if removal carries unnecessary compatibility risk.

**Why removal was rejected in favor of preserve-and-guard:**
- Removing the column requires a new migration (`ALTER TABLE ... DROP COLUMN timezone`), which this task does not forbid outright, but which is a materially larger and riskier change than a DTO-level validation addition: it changes the physical schema that migration `1796185000000` already shipped, requires its own `up()`/`down()` correctness review, and — per `v235-R3`'s own finding — any new migration execution/rollback currently inherits the same `migration:revert` CLI hazard that R5 (later in this same task) is specifically chartered to fix. Introducing a second migration before that hazard is fixed would compound, not reduce, risk.
- Removing the column also changes `GET /settings`'s response shape (the `timezone` field would disappear from the JSON body entirely), which is an observable API-contract change for any existing caller that reads this field today, even read-only — something this task's own instruction treats as a reason to prefer the non-removal path ("without breaking existing API contracts").
- `database/data-source.ts` has `synchronize: false` permanently, so even a "harmless-looking" column drop must go through the same migration-safety discipline as any other schema change — there is no low-risk shortcut here.
- By contrast, preserving the column and guarding it at the DTO layer is a single-file, additive, backward-compatible change: `GET /settings` is unchanged, every existing `PATCH /settings` caller (which omits `timezone` today) is unaffected, and the one new behavior (rejecting any value other than `'Asia/Bangkok'`) is strictly new validation on a field nothing currently relies on being settable.

**Conclusion**: preserve the column as a fixed `'Asia/Bangkok'` value, and reject attempts to change it to another value — exactly this task's documented fallback — chosen because removal's compatibility risk (a new migration, inheriting R3's still-unfixed CLI hazard at the time this decision was made; an observable `GET /settings` response-shape change) was judged unnecessary relative to the risk of the alternative.

```diff
  export class UpdateLowStockAlertSettingsDto {
    ...
+   @IsOptional()
+   @IsIn(['Asia/Bangkok'], { message: 'timezone is fixed to Asia/Bangkok and cannot be changed' })
+   timezone?: string;
  }
```

**Why `@IsOptional()` is mandatory here, not cosmetic**: every existing `PATCH /settings` caller omits `timezone` today (it did not previously exist on this DTO). Without `@IsOptional()`, class-validator's default behavior makes a declared property implicitly required, which would make every existing caller's request start failing validation — a real regression. This was explicitly checked (see "Tests executed," the "omitting timezone... must not regress" test).

**Before this change**, the global `ValidationPipe`'s `forbidNonWhitelisted: true` (`main.ts`) already rejected any `timezone` property in a `PATCH /settings` body outright, since the DTO didn't declare it — but with a generic "property timezone should not exist" message that gave no indication of *why*, and this rejection was never actually exercised by a project-owned test before this round (confirmed: `UpdateLowStockAlertSettingsDto` had no `timezone` field and no test referenced it). The new field makes this an explicit, intentional, well-tested rule with a clear message ("timezone is fixed to Asia/Bangkok and cannot be changed"), and additionally allows a same-value `PATCH` (`timezone: 'Asia/Bangkok'`) to succeed as a harmless no-op rather than being rejected merely for naming the field. The service layer (`updateSettings()` in `low-stock-alerts.service.ts`) was not changed — it already never reads or writes `dto.timezone`, so a validated same-value request has no further effect to verify.

The entity's `timezone` column, its default value, and `GET /settings`'s response (still returning `timezone: "Asia/Bangkok"`) are all unchanged — no database compatibility impact of any kind.

## Tests executed and results

All run via `node -r ts-node/register -r tsconfig-paths/register --test`, no new dependency installed.

**Pre-change sanity check** (not a project test, a one-off orientation check, run before writing any code): confirmed `Intl.DateTimeFormat` with `timeZone: 'Asia/Bangkok'` produces correct output in this Node runtime (`2026-12-04T03:09:00.000Z` → `2026-12-04 10:09:00 +07:00 (Asia/Bangkok)`, correctly +7 hours) — establishing the fix does not require a new dependency before committing to that approach.

**`dto/recipient.dto.spec.ts`** (no database needed): **12/12 passed** (8 pre-existing + 4 new): the 4 new tests cover omitting `timezone` (must remain valid — regression check), setting it to `'Asia/Bangkok'` explicitly (accepted, no-op), setting it to any other value (`'America/New_York'`, `'UTC'`, `''`, `'asia/bangkok'` — all rejected, case-sensitive exact match required) with the exact expected message text confirmed present.

**`low-stock-alert-report.service.spec.ts`** (real Puppeteer PDF generation, no database needed): **10/10 passed** (6 pre-existing + 4 new): `formatBangkokTimestamp()` tested directly against known UTC instants (midnight UTC → 07:00 Bangkok same day; an instant that crosses the UTC/Bangkok calendar-day boundary), confirmed the output always carries both `+07:00` and `(Asia/Bangkok)` and never resembles an unlabeled UTC `Z`-suffixed string, confirmed the `+07:00` offset is identical in June and December (no DST), and confirmed `generatePdf()` still succeeds end-to-end with the new formatter wired into `buildHtml()`. (The rendered PDF's binary content was not text-extracted — Puppeteer's PDF output has no reliably-greppable plain-text layer, and no PDF-text-extraction library is installed or warranted; `formatBangkokTimestamp()` is the exact function `buildHtml()` calls, so testing it directly is equivalent evidence without adding a dependency.)

**`low-stock-alerts-http.integration.spec.ts`** — one test added after an advisor review flagged that every `timezone`-guard test up to that point validated the DTO class directly (`validate()`), never through the real global `ValidationPipe`'s actual `whitelist`/`forbidNonWhitelisted`/`transform` configuration via a real HTTP request. This is exactly the blind spot that let the earlier "`POST /send` returns 201 not 200" defect slip past 62 direct-call tests in an earlier v235 round — closed here the same way, for this new field: `PATCH /settings` with `{ timezone: 'America/New_York' }` through the real booted `AppModule` now has a dedicated test confirming **400**, run and passing (16/16 in that file, up from 15).

**Full `low-stock-alerts` suite regression** (all `.spec.ts` files under the module, plus the migration's own dedicated spec), against a fresh scratch database (restored from `database/schema_dump_53(with_data)_backup.sql`, the newest schema dump present at the time of this round, independently re-checked for a newer one before reuse; identity independently verified via `SELECT current_database()` before every connection): **86/86 passed** (77 pre-existing + 9 new from this round: 4 DTO tests + 4 report-service tests + 1 HTTP test). This directly confirms: existing settings behavior (interval/enabled updates) remains correct; manual send (`POST /send`) and automatic delivery (episode/scheduler integration tests) are unchanged and still pass; scheduler locking/concurrency tests are unchanged and still pass; all 9 HTTP endpoints (including the real-pipeline `GET`/`PATCH /settings` round-trip test and the new timezone-rejection test) still pass.

**Broader `inventory` + `overview` regression**, same scratch database: **174/175 passed** — the one failure (`items-activation-reorder-point.integration.spec.ts`) is the same pre-existing, unrelated v231 test-fixture-filter issue documented in every prior v235 round's report (its own fixture-exclusion filter doesn't account for this feature's `V235%`-prefixed fixtures on a shared scratch database); re-confirmed by identical failure message and location to the previously-documented baseline. No new failure was introduced. (166 pre-existing total + 9 new from this round = 175; 165 pre-existing passes + 9 new passes = 174.)

**TypeScript** (`npx tsc --noEmit -p tsconfig.json`): **31 total errors, 0 in any file touched this round**, identical to the previously-documented baseline (`job-parts.*`, `user-access.service.spec.ts`, both pre-existing and unrelated).

The scratch database `cirrus_scratch_v235r4` was dropped at the end of this phase.

## Confirmed defects and corrections

| Defect | Correction |
|---|---|
| PDF "Generated:" timestamp rendered in UTC, unlabeled (R3 MEDIUM finding) | `formatBangkokTimestamp()` added; PDF now renders Asia/Bangkok local time labeled with both `+07:00` and `(Asia/Bangkok)` |
| `settings.timezone` stored/API-visible but had zero effect on behavior, and any value could in principle have been requested (R3 MEDIUM finding) | `UpdateLowStockAlertSettingsDto.timezone` added, restricted to the single literal `'Asia/Bangkok'` via `@IsIn`, with an explicit, unambiguous rejection message for any other value; `@IsOptional()` preserves backward compatibility for every existing caller |

No other defect was found or corrected in this phase. Scheduling arithmetic, episode semantics, and the alert interval were not touched, per this task's explicit instruction.

## Remaining limitations

- `GET /logs` and other JSON API responses still serialize `timestamptz` fields as ISO-8601 UTC strings (this codebase's one existing, system-wide convention) rather than Asia/Bangkok-labeled strings — a deliberate scope decision (see "Scope decision" above), not an oversight, and not corrected in this phase.
- The `timezone` column itself was not removed from the schema; it remains present, defaulting to and now enforced as `'Asia/Bangkok'` only. This is the explicitly chosen, documented approach, not a limitation of the fix, but is noted here for completeness since the task's preferred first option (removal) was not taken.
- `settings.timezone`'s value is still read by zero scheduling/reporting logic — this phase did not wire the column into any computation (correctly so: the scheduling model is duration-based and timezone-invariant by design, and the task explicitly forbids introducing timezone-configurable scheduling). The column's only remaining purpose is to record, and allow re-affirming, the fixed policy value.

## Live DB safety confirmation

`cirrus_db` (the Live DB) was never connected to, queried, migrated, or modified at any point during this phase. All test execution used the disposable scratch database `cirrus_scratch_v235r4`, independently verified via `SELECT current_database()` before every connection, and dropped at the end of this phase. No `.env` file was modified. No real SMTP server was configured or contacted. No dependency was installed. No Git operation was performed.

## Final classification: **PASS**

All required R4 work items were implemented, all required test categories were added or confirmed via regression, zero new TypeScript errors were introduced, zero new test regressions were introduced (the one broader-regression failure is the same pre-existing, unrelated, previously-documented issue), and the Live DB was never accessed. R5 may now begin.
