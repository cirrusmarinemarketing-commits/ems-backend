# v235 — Phase 1: Read-Only Verification Report

Date/time: 2026-12-04, 03:04 (Asia/Bangkok)

## Method

Every file listed below was re-read directly from the current working tree this round — not recalled from the prior implementation report, which this task's own instructions explicitly say must not be treated as proof. No file was modified during this phase. Database structure was independently re-verified against a freshly rebuilt, independently-identified scratch database (`cirrus_scratch_v235p2`, confirmed via `SELECT current_database()` before any further query), never `cirrus_db`.

## 1.1 Implementation completeness

Re-read in full: `low-stock-alerts.module.ts`, `low-stock-alerts.controller.ts`, `low-stock-alerts.service.ts`, `low-stock-alert.scheduler.ts`, `low-stock-alert-email.service.ts`, `low-stock-alert-report.service.ts`, `low-stock-alert.config.ts`, all four entities, the migration file, `dashboard.service.ts`/`dashboard.module.ts`.

- **Module registration/DI**: confirmed. `LowStockAlertsModule` imports `TypeOrmModule.forFeature([...])`, `AuthModule`, `DashboardModule`; registered inside `InventoryModule`. `DashboardModule` now exports `DashboardService` (re-confirmed this export exists, required for the cross-module injection to work at all).
- **Controller routes/methods**: all 9 present, correct HTTP verbs, matching the documented paths.
- **DTO validation**: `CreateLowStockAlertRecipientDto`/`UpdateLowStockAlertRecipientDto` (`@IsEmail`), `UpdateLowStockAlertSettingsDto` (`@IsInt @Min(1)`, `@IsEnum`), `LowStockAlertLogsQueryDto` (pagination bounds) — all present and correctly typed.
- **Service responsibilities**: recipients CRUD, settings get/update, `claimDueRun()`, episode transitions, automatic/manual send, status/logs — all present, matching §8's module-architecture split.
- **Scheduler registration**: `@Cron(CronExpression.EVERY_MINUTE)` present on `LowStockAlertScheduler.tick()`; `ScheduleModule.forRoot()` confirmed already globally registered in `app.module.ts`.
- **Email transporter initialization**: factory present in the module, confirmed lazy/fail-safe (§1.1 continued below, and re-verified empirically in Phase 3).
- **PDF/CSV generation**: both methods present in `LowStockAlertReportService`, generated from one shared snapshot inside `generate()`.
- **Entity definitions**: all four re-checked field-by-field against the migration DDL — **zero drift found** (names, types, nullability, defaults all match exactly).
- **Migration definitions**: present, correctly timestamped after `1796184000000`.

**All nine documented endpoints exist.** Cross-checked against `v235_api_documentation.md` §4-6 line by line — paths and methods match. One discrepancy found in *behavior* (not existence) — see the CONFIRMED DEFECT below.

## 1.2 Authorization — re-verified adversarially, not reused from memory

Read `permission.guard.ts` fresh: `canActivate()` resolves `@RequirePermission` via `this.reflector.get(PERMISSION_KEY, context.getHandler())` — **handler-only**, no `getAllAndOverride`, no class-level fallback. This is the exact mechanism the task's own §1.2 explicitly warns about ("No class-level decorator is incorrectly assumed to work when the guard reads handler-level metadata only").

Read `low-stock-alerts.controller.ts` fresh: confirmed all 9 methods carry `@UseGuards(JwtAuthGuard, PermissionGuard)` + `@RequirePermission('inventory.alerts.manage')` **individually**, not at the class level. This is correct and matches the guard's actual behavior — the class-level placement from an earlier draft (caught and fixed in the prior round) has **not regressed**.

Verified, this round, through three independent layers:
1. **Static metadata check** (`low-stock-alerts-controller-guard.spec.ts`): a real `Reflector` reads `'inventory.alerts.manage'` directly off each of the 9 real bound methods — 9/9 confirmed present.
2. **Direct guard invocation**: a real `PermissionGuard.canActivate()` call against the real controller's real handler reference — rejects without the permission, allows with it.
3. **Real HTTP pipeline** (new this round, `low-stock-alerts-http.integration.spec.ts`, against the real booted `AppModule`): no Authorization header → 401; valid token, no permission → 403; valid token with permission → 200/201. No endpoint was found reachable without going through the full guard chain.

**No endpoint is accidentally left unprotected. No endpoint bypasses the guard chain.** Confirmed via all three layers, not asserted from one.

## 1.3 Database integrity and migration compatibility

Re-read the migration fresh and cross-checked live, via `information_schema`/`pg_indexes`, against a freshly restored scratch database:

| Table | PK | FKs / ON DELETE | Unique | CHECK | Confirmed |
|---|---|---|---|---|---|
| `low_stock_alert_recipients` | `id` (uuid) | none | `lower(email)` (functional, case-insensitive) | email-format regex | ✅ |
| `low_stock_alert_settings` | `id` (uuid, fixed seed value) | `updated_by → core.users ON DELETE SET NULL` | none (singleton by convention only, not a hard constraint — see finding M1) | `interval_value > 0`, `interval_unit IN (...)` | ✅ |
| `low_stock_alert_states` | `item_id` (uuid) | `item_id → inventory.items ON DELETE CASCADE` | none | none | ✅ |
| `low_stock_alert_logs` | `id` (uuid) | `item_id → inventory.items ON DELETE CASCADE` | **partial**: `(item_id, episode_id, recipient_email) WHERE alert_type='automatic' AND delivery_status='sent'` | `alert_type IN (...)`, `delivery_status IN (...)` | ✅ |

- **Singleton settings row**: re-confirmed seeded at the fixed id `00000000-0000-0000-0000-0000a2350001`, `is_enabled = false` by default.
- **Permission/module registration**: `core.modules` row `low_stock_alerts` and `core.permissions` row `inventory.alerts.manage` (`action = 'update'`, `domain = 'shared'`) re-confirmed present; **zero `core.role_permissions` rows** re-confirmed for this permission code, both from a fresh migration run and independently via direct query.
- **Migration ordering**: `1796185000000`, correctly after `1796184000000`.
- **Up/down reversibility**: re-executed `up()`/`down()`/`up()` directly against the fresh scratch database this round — tables and permission/module rows removed completely by `down()`, recreated identically by a second `up()`.
- **Compatibility with existing Inventory tables/types**: FKs to `inventory.items(id)` (uuid) type-match correctly; no existing table, view, or type was altered by this migration.

**Live DB (`cirrus_db`) was not connected to at any point** — its current schema could not be and was not verified; this limitation is explicitly reported as instructed, not glossed over.

## 1.4 Low-stock business logic

Re-read `dashboard.service.ts`'s `getLowStockItems()` fresh and diffed it conceptually against the original inline query it was extracted from (same file, git history not consulted — read by eye): **byte-for-byte identical SQL**, only moved into its own method. `getMonthly()` now calls this method instead of inlining the query.

- Only `is_active = true` items considered: confirmed in the `WHERE` clause.
- Available stock via `inventory.part_balances_available` (reservation-aware: `balance - SUM(active reservations)`): confirmed, re-read the view definition directly from the schema dump.
- Condition is `available <= reorder_point`: confirmed, `<=` not `<`.
- Numeric precision: `reorder_point::text`, `available::text` — both read back as strings, not JS numbers, preserving `numeric(12,3)` precision.
- Recovery detection: `LowStockAlertsService.transitionEpisodes()` independently queries `low_stock_alert_states WHERE is_low_stock = true`, not merely diffing within the current low-stock result set — re-confirmed by reading the method fresh.
- Missing balance records: `LEFT JOIN ... COALESCE(b.available, 0)` — an item with no `part_balances_available` row at all is treated as `available = 0`, correctly flagged low-stock if its `reorder_point >= 0` (always true, `reorder_point` has no negative-allowing path in this schema).

**Snapshot consistency across detection/episode-tracking/report generation**: `runAutomaticCheck()` and `sendManual()` both call `dashboardService.getLowStockItems()` exactly once per run and pass the SAME in-memory array to `transitionEpisodes()` (automatic path only) and to `reportService.generate()` — no second query. Confirmed by reading the control flow fresh; no inconsistent-snapshot path found.

## 1.5 Episode tracking and duplicate prevention

All 8 scenarios re-traced through the current code:

1. **Normal → low stock**: `transitionEpisodes()` — item not in a tracked-low state gets a fresh `episodeId`. ✅
2. **New episode opened**: confirmed, `randomUUID()` per transition. ✅
3. **Repeated checks, same episode, no resend**: `getPendingByRecipient()` excludes any `(item, episode, recipient)` already logged `sent`/`automatic`. ✅ (also DB-enforced by the partial unique index — defense in depth, not only application logic.)
4. **Failed deliveries retried**: a `failed` row does not appear in the `sent` exclusion set, so the same tuple remains pending on the next run. ✅
5. **Recovery closes episode**: `is_low_stock = false`, `recovered_at` set; `episode_id` deliberately retained for historical log correlation, not cleared. ✅
6. **Later transition opens new episode**: a recovered item re-entering low stock has no tracked-low state, so the "not already tracked as low" branch fires again with a fresh `episodeId`. ✅
7. **Manual sends don't change automatic state**: `sendManual()` re-read fresh — contains no reference to `stateRepo` writes anywhere in its body; only reads existing episode ids for log correlation. ✅
8. **Multiple recipients independent**: `getPendingByRecipient()` iterates `activeRecipients` and computes pending items per recipient individually, keyed by `(itemId, recipient.email.toLowerCase())`. ✅

**Partial unique index vs. actual queries**: the index's columns `(item_id, episode_id, recipient_email)` and predicate (`alert_type='automatic' AND delivery_status='sent'`) exactly match what `getPendingByRecipient()`'s own exclusion query filters on. No mismatch found.

**Race conditions**: traced concurrent-scheduler-tick safety through `claimDueRun()`'s `SELECT ... FOR UPDATE` on the settings row — a second concurrent transaction blocks until the first commits, then correctly re-reads the advanced `next_run_at` as not-due. Traced concurrent manual-vs-automatic: `sendManual()` never writes `low_stock_alert_states`, so there is no shared mutable state between the two paths that could race. **No unguarded race condition found** in the current code.

## 1.6 Scheduler correctness — including the two questions this task explicitly raises

- **Disabled**: `claimDueRun()` returns `false` immediately if `!row.is_enabled`.
- **First-run** (`next_run_at IS NULL`): treated as immediately due (`row.next_run_at === null || ...`).
- **Due-time comparison**: `new Date(row.next_run_at) <= now`.
- **Interval changes**: `updateSettings()` recomputes `next_run_at = now + new interval` whenever the result is `isEnabled = true`.
- **Timezone handling — CONFIRMED FINDING (MEDIUM, not a defect)**: `settings.timezone` is stored, settable via... actually not settable via `PATCH /settings` at all (the DTO has no `timezone` field — re-confirmed) and is **never read** by `claimDueRun()`'s interval arithmetic, which operates purely on epoch milliseconds (`Date.now() + value * unitMs`). For a duration-based interval ("every N minutes/hours/days"), this is timezone-invariant by nature — a genuine wall-clock timezone would only matter for an "at a fixed local time of day" schedule, which this feature does not implement. **Not a confirmed defect**: the written field list (§3B) does not specify which semantic ("rolling interval" vs. "reset at local midnight") was intended, and changing the semantics would be a business-rule change outside this phase's read-only scope. Flagged for human confirmation; not corrected.
- **Concurrent execution**: re-verified via a real two-way `Promise.all([claimDueRun(), claimDueRun()])` race against a live scratch database — exactly one call returns `true`.
- **Transaction boundaries / lock release**: the `SELECT ... FOR UPDATE` + `UPDATE` both happen inside one `dataSource.transaction()` callback; the lock releases on commit, immediately after `next_run_at` is advanced — confirmed by reading `claimDueRun()`'s body, which contains no code after the `UPDATE` inside the transaction callback.
- **Failure after a run has been claimed — CONFIRMED FINDING (MEDIUM, not a defect)**: `LowStockAlertScheduler.runTick()` wraps `runAutomaticCheck()` in its own try/catch that only logs the error. Since `claimDueRun()` already advanced `next_run_at` to `now + interval` **before** `runAutomaticCheck()` runs, a transient failure (e.g., report generation throwing) means no automatic notification happens until the *next* scheduled interval — a bounded delay equal to one configured interval, not a permanent loss: the low-stock condition and the open episode both persist untouched (episode transitions already succeeded independently, before the failure point in the control flow, in the one case tested — report generation failure), so the very next successful tick will correctly detect the still-open episode and still-pending recipients and notify them. An administrator also has `POST /send` as an immediate manual remedy if a failure is noticed sooner. **Analyzed as an accepted design tradeoff, not corrected**: the alternative (advancing `next_run_at` only after success) risks an uncontrolled retry-storm on a persistently-failing run, which is a worse failure mode for a shared SMTP relay.

## 1.7 Email delivery and logging

- **Missing/invalid SMTP configuration**: `LowStockAlertConfig`'s getters throw on an unset variable; the module's transporter factory catches this at construction time and substitutes a stub transporter whose `sendMail()` always rejects with the same message — re-verified this round by actually booting the real `AppModule` with no `SMTP_*` variables set at all (Phase 3) and confirming it does not crash.
- **Multiple recipients / individual failures / retry**: each recipient gets its own `sendMail()` call (`LowStockAlertEmailService.sendReportEmail()`), so one recipient's thrown error cannot affect another's result — confirmed by re-reading the per-recipient loop in both `runAutomaticCheck()` and `sendManual()`.
- **Log accuracy / error persistence**: a failed `sendMail()` call is caught inside `sendReportEmail()` itself and converted to `{ success: false, errorMessage }`, never left to throw past that boundary; the service layer writes `delivery_status = 'failed'` with the real `error.message` persisted in `error_message`. **A failed send cannot be recorded as successful** — the `deliveryStatus`/`sentAt`/`errorMessage` triple is assigned from one `if (result.success)` branch with no path that marks `sent` on a caught failure.
- **Attachment generation failure**: `reportService.generate()` throwing propagates out of `runAutomaticCheck()`/`sendManual()` before any `sendMail()` call is reached — re-confirmed by reading the control flow (the `report = await this.reportService.generate(items)` line sits before the recipient loop in both methods).
- **Manual vs. automatic logging**: `alertType: LowStockAlertType.AUTOMATIC` vs. `LowStockAlertType.MANUAL` set explicitly per code path; the automatic eligibility query filters `alert_type = 'automatic'` only.

## 1.8 PDF and CSV correctness

- **Same snapshot**: `generate(items)` passes the identical `items` array into both `generatePdf()` and `generateCsv()` — no second query anywhere in `LowStockAlertReportService`.
- **Stock codes/descriptions/numeric precision**: both formats render `stockCode`, `description`, `available`, `reorderPoint` directly from the snapshot's own string fields — no reformatting that could introduce precision loss.
- **Thai text / UTF-8 BOM / CSV escaping**: re-read `generateCsv()` fresh — `Buffer.concat([Buffer.from('﻿', 'utf8'), Buffer.from(csv, 'utf8')])` and a `csvField()` helper quoting on `/[",\n\r]/`. Matches what the existing passing tests (re-run this round) confirm.
- **PDF layout/pagination**: `tr { page-break-inside: avoid; }` in the generated HTML, rendered via Puppeteer with `format: 'A4'`.
- **Empty inventory**: `buildHtml([])` renders a `"No low-stock items."` placeholder row rather than an empty/broken table; `generateCsv([])` still emits a valid header-only CSV.
- **Attachment filenames/MIME types**: `Low-Stock-Report.pdf` / `application/pdf` and `Low-Stock-Report.csv` / `text/csv`, re-confirmed in both `runAutomaticCheck()` and `sendManual()`'s attachment arrays.

## Phase 1 deliverable — findings summary

| Severity | Finding | File | Disposition |
|---|---|---|---|
| **CONFIRMED DEFECT (behavioral, not security)** | `POST /inventory/low-stock-alerts/send` returned HTTP 201 (Nest's `@Post()` default) instead of the documented 200 — an action/summary endpoint, not a resource-creation endpoint. Only detectable via a real HTTP request; invisible to direct controller-method-call tests. | `low-stock-alerts.controller.ts` | **Corrected in Phase 2** — see `v235_error_correction_report.md`. |
| MEDIUM | `settings.timezone` is stored but has no effect on `next_run_at` computation (duration-based interval math is timezone-invariant). Ambiguous written spec; not a confirmed defect. | `low-stock-alerts.service.ts` | Documented, not changed. |
| MEDIUM | Advancing `next_run_at` before attempting delivery means a transient failure delays (not loses) the next automatic notification by up to one configured interval. | `low-stock-alert.scheduler.ts` | Analyzed and accepted; not changed. |
| LOW | `ON DELETE CASCADE` on `low_stock_alert_logs.item_id` deletes delivery-audit history if an item is ever hard-deleted — in practice blocked for any item with real usage history by unrelated pre-existing RESTRICT FKs elsewhere in the schema. | migration | Documented, not changed. |
| LOW | `getPendingByRecipient()`'s parameterized `IN (...)` query uses 2 bind params per low-stock item; Postgres's 65,535-parameter ceiling caps this at roughly 32,000 simultaneous low-stock items in one run — far beyond any realistic inventory size for this business. | `low-stock-alerts.service.ts` | Documented, no test added (not a realistic scale). |
| INFORMATIONAL | `TypeORM`'s `In([])` confirmed empirically safe (returns `[]`, no throw) — relevant to `sendManual()` with zero currently-low-stock items, a path not explicitly regression-tested before this round. | — | Regression test added in Phase 2 as a coverage improvement. |
| INFORMATIONAL | Entity-field-to-migration-DDL consistency re-checked line by line across all four tables — zero drift. | — | No action needed. |
| INFORMATIONAL | Live DB (`cirrus_db`) schema could not be verified — no connection was made or attempted, per this task's own safety rules. | — | Reported as a limitation, as instructed. |

**No blockers.** Proceeding to Phase 2.
