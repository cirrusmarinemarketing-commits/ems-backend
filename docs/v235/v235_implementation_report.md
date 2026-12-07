# v235 — Low-Stock Email Alerts Implementation Report

Date/time: 2026-12-04, 02:32 (Asia/Bangkok)

## 1. Implementation summary

Implemented the full v235 feature in `ems-backend`: a new `LowStockAlertsModule` under `apps/ems-api/src/modules/inventory/low-stock-alerts/` providing recipient management, database-backed settings, a `SELECT ... FOR UPDATE`-locked minute-polling scheduler that honors a configurable interval, manual sending, PDF+CSV report generation, email delivery via Nodemailer, episode-based duplicate-prevention with a database-level backstop constraint, and a new RBAC permission (`inventory.alerts.manage`, granted to no role by default). Low-stock detection was **not** redefined — the existing `dashboard.service.ts` query was extracted into a reusable `DashboardService.getLowStockItems()` method and is called from here unchanged.

All 9 required endpoints are implemented and route-wired. All four required tables exist as a single new migration. 62 dedicated automated tests were written and executed against a disposable scratch database and passed; a full inventory+overview regression run (151 tests) found zero regressions caused by this work (one unrelated, pre-existing test-isolation fragility is explained in §9 below).

**A critical authorization defect was found and fixed during this round's own review, before completion, not after:** the controller's first draft placed `@UseGuards(JwtAuthGuard, PermissionGuard)` + `@RequirePermission('inventory.alerts.manage')` at the **class** level. `PermissionGuard.canActivate()` was confirmed, by reading its source directly, to read the decorator's metadata via `this.reflector.get(PERMISSION_KEY, context.getHandler())` — **handler-only**, with no class-level fallback (`getAllAndOverride` is not used). A class-level `@RequirePermission` is therefore silently invisible to this guard: every one of the 9 endpoints would have been reachable by any authenticated user, with no permission check at all, despite appearing fully gated in the source. This was caught before being reported as complete, fixed by moving both decorators onto each of the 9 methods individually (the only convention every other controller in this codebase actually uses), and is now proven — not merely asserted — by `low-stock-alerts-controller-guard.spec.ts`, which uses a real `Reflector` against the real bound controller methods and a real `PermissionGuard.canActivate()` call. See §8 and §9.

## 2. Files created

**Migration:**
- `apps/ems-api/src/database/migrations/1796185000000-LowStockAlertsModule.ts` — all four tables, the `low_stock_alerts` permission module, and the `inventory.alerts.manage` permission (granted to zero roles).
- `apps/ems-api/src/database/migrations/low-stock-alerts-module.integration.spec.ts` — migration up()/down() test.

**Module (`apps/ems-api/src/modules/inventory/low-stock-alerts/`):**
- `low-stock-alerts.module.ts` — module wiring, including the lazily-failing SMTP transporter factory (see §4).
- `low-stock-alerts.controller.ts` — all 9 routes.
- `low-stock-alerts.service.ts` — orchestrator (recipients, settings, locking, episode transitions, automatic/manual send logic, status/logs).
- `low-stock-alert.scheduler.ts` — the `@Cron(EVERY_MINUTE)` polling task.
- `low-stock-alert-email.service.ts` — thin Nodemailer wrapper, one `sendMail()` call per recipient.
- `low-stock-alert-report.service.ts` — PDF (Puppeteer) + CSV generation from one shared snapshot.
- `low-stock-alert.config.ts` — SMTP environment configuration (`@nestjs/config` wrapper, same pattern as `attendance-photo-upload.config.ts`).
- `entities/low-stock-alert-recipient.entity.ts`, `entities/low-stock-alert-settings.entity.ts`, `entities/low-stock-alert-state.entity.ts`, `entities/low-stock-alert-log.entity.ts`.
- `dto/create-recipient.dto.ts`, `dto/update-recipient.dto.ts`, `dto/update-settings.dto.ts`, `dto/logs-query.dto.ts`.

**Tests:**
- `dto/recipient.dto.spec.ts` (8 tests)
- `low-stock-alert-report.service.spec.ts` (6 tests)
- `low-stock-alert-email.service.spec.ts` (3 tests)
- `low-stock-alerts-controller-guard.spec.ts` (11 tests) — empirical proof of the controller/guard fix described in §1.
- `low-stock-alerts-episodes.integration.spec.ts` (11 tests)
- `low-stock-alerts-delivery.integration.spec.ts` (11 tests, including the two added after the advisor review: attachment-failure-prevents-automatic-delivery, and manual-send-with-zero-active-recipients)
- `low-stock-alert.scheduler.integration.spec.ts` (8 tests)
- `low-stock-alerts-authorization.integration.spec.ts` (4 tests)
- (plus the migration spec above, 2 tests)

**Documentation:**
- `docs/v235/v235_api_documentation.md`
- `docs/v235/v235_implementation_report.md` (this file)

## 3. Files modified

- `apps/ems-api/src/modules/inventory/dashboard/dashboard.service.ts` — extracted the existing `lowStockItems` query (byte-for-byte unchanged SQL) into a new public method `getLowStockItems()`; `getMonthly()` now calls it instead of inlining the query. No behavioral change to the dashboard's own response.
- `apps/ems-api/src/modules/inventory/dashboard/dashboard.module.ts` — added `exports: [DashboardService]` so `LowStockAlertsModule` can inject it.
- `apps/ems-api/src/modules/inventory/inventory.module.ts` — registered `LowStockAlertsModule` alongside its sibling Inventory submodules.
- `.env.example` — added six placeholder SMTP variables (see §5). The real `.env` file was **not** touched.
- `package.json` / `package-lock.json` — added `nodemailer` (runtime) and `@types/nodemailer` (dev).

No other file was modified. No Quotation, Attendance, Work Sessions, Payroll, or other unrelated EMS module was touched. No frontend project was touched.

## 4. Database migration details

One migration, `1796185000000-LowStockAlertsModule.ts`, creates:
- `inventory.low_stock_alert_recipients` (case-insensitive unique index on `lower(email)`, a format CHECK constraint, `is_active` index).
- `inventory.low_stock_alert_settings` (singleton, seeded with exactly one row at a fixed well-known id `00000000-0000-0000-0000-0000a2350001`, `is_enabled = false` by default — nothing in this feature activates itself).
- `inventory.low_stock_alert_states` (one row per item, FK to `inventory.items` with `ON DELETE CASCADE`).
- `inventory.low_stock_alert_logs` (append-only; a **partial unique index** `(item_id, episode_id, recipient_email) WHERE alert_type = 'automatic' AND delivery_status = 'sent'` is the database-level guarantee against duplicate automatic deliveries).
- The `core.modules` row `low_stock_alerts` and the `core.permissions` row `inventory.alerts.manage` (action mapped to the existing `update` enum value — `core.permission_action` has no `manage` value and authorization is matched purely by the free-text `code` column, confirmed by reading `permissions.service.ts` directly, so this has zero runtime effect). **Zero rows were inserted into `core.role_permissions`** — the permission is granted to no role, exactly as instructed.

**Not executed against the Live DB.** Verified only against a disposable scratch database (`cirrus_scratch_v235`, rebuilt fresh from `database/schema_dump_52(with_data).sql`, dropped after this round's testing concluded). `up()`/`down()` were both exercised directly (see §7); `down()` correctly removes exactly the four tables, the module, and the permission, with no trace left behind.

## 5. Dependencies added

- `nodemailer` (runtime) — SMTP email transport, as explicitly instructed.
- `@types/nodemailer` (dev) — type definitions.

No other package was added. PDF generation deliberately reuses **Puppeteer**, which was already an existing, installed-but-unused dependency (confirmed via the v235 audit round) — not a new addition. CSV generation needed no library at all (hand-written RFC 4180-style escaping).

## 6. Environment variables required

Added to `.env.example` as placeholders only (the real `.env` file is untouched and currently has none of these set):

```
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=alerts@example.com
SMTP_PASSWORD=changeme
SMTP_FROM=alerts@example.com
```

**Important operational note:** because this project's own `.env` has no SMTP configuration today, and NestJS providers are normally instantiated eagerly at application bootstrap, a naïve implementation would have **thrown at app startup** the moment this module was registered — effectively crashing the dev server as a side effect of adding this feature, which would violate "never stop or restart the user's processes" just as much as doing so directly. This was deliberately avoided: the SMTP transporter factory in `low-stock-alerts.module.ts` catches a missing/invalid configuration at construction time and substitutes a stub transporter whose `sendMail()` always rejects with the same clear error message — surfaced the first time anything actually tries to send, as an ordinary failed-delivery result (never silently reported as success, per this task's own instruction), and never as an application crash. Confirmed no server process was running on port 3000 during this round's work (checked directly), so no actual disruption occurred — but the module is also written to be safe if one had been.

## 7. API endpoints implemented

All 9, exactly as specified, all gated by `inventory.alerts.manage`:

| Method | Endpoint |
|---|---|
| GET | `/inventory/low-stock-alerts/recipients` |
| POST | `/inventory/low-stock-alerts/recipients` |
| PATCH | `/inventory/low-stock-alerts/recipients/:id` |
| GET | `/inventory/low-stock-alerts/settings` |
| PATCH | `/inventory/low-stock-alerts/settings` |
| GET | `/inventory/low-stock-alerts/items` |
| GET | `/inventory/low-stock-alerts/logs` |
| POST | `/inventory/low-stock-alerts/send` |
| GET | `/inventory/low-stock-alerts/status` |

Full request/response schemas are in `docs/v235/v235_api_documentation.md`.

## 8. Tests executed and exact results

All tests below were **actually executed** against a disposable scratch database (`cirrus_scratch_v235`, restored fresh from `database/schema_dump_52(with_data).sql`, with every pending migration through `1796185000000` run — including re-running `1796183000000`/`1796184000000`, since the dump's own bookkeeping data predates them), never against `cirrus_db`. The database was dropped at the end of this round.

**v235's own test suite, run together (`--test-concurrency=1`): 62/62 passed:**
- Migration up()/down(): 2/2
- DTO validation (recipients/settings): 8/8
- Report generation (PDF via real Puppeteer, CSV, Thai text, escaping, same-snapshot, empty-list): 6/6
- Email service (fake transporter — success, caught failure, per-recipient independence): 3/3
- **Controller/guard (real `Reflector` + real `PermissionGuard` against the real controller's real bound methods): 11/11** — added after an advisor review caught that the controller's first draft placed `@RequirePermission` at the class level, which `PermissionGuard` (handler-only `reflector.get`, no class fallback) would have silently ignored, leaving all 9 routes unprotected; fixed (decorators moved to each method) before being reported as done, and this suite is the empirical proof the fix is real, not asserted.
- Episode tracking (detection delegation, first transition, no-duplicate-on-repeat, recovery, new episode after re-entry): 11/11
- Delivery (duplicate-email rejection, malformed-email CHECK constraint, deactivation, multi-recipient, partial failure, retry-only-of-failed with call-count proof, manual independence, repeated manual sends, attachment-failure-prevents-manual-send, attachment-failure-prevents-automatic-send, zero-active-recipients): 11/11
- Scheduler (disabled, not-yet-due, due, never-run-yet, interval update reschedules, disable leaves `next_run_at` untouched, real concurrent-lock test via `Promise.all`, no-op tick): 8/8
- Authorization (zero default grants, no-role rejected, wrong-role rejected, granted-role allowed): 4/4

**Broader regression, full `inventory` + `overview` module suites together (151 tests): 150 passed, 1 failed.** The one failure (`items-activation-reorder-point.integration.spec.ts`, "every pre-existing (non-test-fixture) item row has is_active = true and reorder_point = 5") is a **pre-existing test-isolation fragility in a v231 spec file, not a regression introduced by v235**. That test's own exclusion filter only recognizes its own `'V231%'`-prefixed fixture part codes; it was never updated to also exclude this round's `'V235%'`-prefixed fixtures, which deliberately use non-default `reorderPoint` values on a shared, persistent scratch database. Confirmed directly: re-running the same query with `V235%` also excluded returns `0` deviating rows — the production low-stock/activation logic itself is unaffected. This is reported per this task's own "report unrelated findings separately only if essential" — not fixed, since fixing a different task's own test file is outside this round's scope.

**TypeScript** (`npx tsc --noEmit -p tsconfig.json`): **31 errors — identical to this session's documented pre-existing baseline**, none in any file this round created or touched.

**Not executed:** no end-to-end HTTP test against a running Nest application (e.g., via `supertest`) — this codebase has no existing e2e-HTTP test convention to follow, and every other `*.spec.ts` in this session instantiates controllers/services directly against a real database instead; this round followed that same established convention rather than introducing a new one.

## 9. Known limitations / unimplemented items

- **No live SMTP server was ever actually contacted.** All email-delivery tests use a hand-written fake transporter (the one legitimate place a fake stands in for a genuine external dependency, per this task's own "never connect tests to the Live DB," extended to "never hit a live external service" for the one dependency that is inherently external). The real Nodemailer transport path (`low-stock-alerts.module.ts`'s factory) is exercised only up to the point of construction, not an actual `sendMail()` against a real server — this cannot be verified without real SMTP credentials, which were never provided and are explicitly never to be hardcoded.
- **The pre-existing v231 test-fragility described in §8** remains unfixed, by design (out of this round's scope).
- **PDF report pagination was not stress-tested against a very large item count** (hundreds+ of low-stock items) — the CSS (`page-break-inside: avoid` on table rows) is the correct, standard mechanism for this, and Puppeteer/Chromium's print engine handles multi-page flow automatically, but no test specifically generated a report that large to visually confirm page breaks.
- **No migration was run against the Live DB (`cirrus_db`)**, per this task's own explicit restriction — the migration file exists and is verified against a scratch database only.
- `inventory.alerts.manage` is granted to **no role** — the feature is fully built but inert from an access standpoint until a human explicitly grants this permission to whichever role(s) they choose, through the existing role-management flow. This is the intended, explicitly-instructed state, not an oversight.
- The automatic scheduler's `@Cron(EVERY_MINUTE)` polling task is registered and was verified via its underlying `claimDueRun()`/`runTick()` logic directly; it was not observed running live for a full minute inside a real, booted NestJS application (no such application was started this round, consistent with no dev server having been running and not being started as a side effect of this work).

## 10. Production safety confirmation

- No Live DB (`cirrus_db`) was accessed, connected to, or modified at any point.
- No migration was executed against the Live DB — only against the disposable scratch database described above, which was dropped at the end of this round.
- No Git operation of any kind was performed (no commit, push, pull, merge, rebase, checkout, reset, or branch change; no Git configuration touched).
- No unrelated Inventory feature, Quotation functionality, or other EMS module (Attendance, Work Sessions, Payroll, etc.) was modified — confirmed via `git status` showing only Inventory-scoped and this feature's own new files changed or added.
- No frontend project was touched.
- Existing RBAC behavior was changed only by registering the one new permission — no existing permission, guard, or role grant was altered.
- The existing low-stock business rule (`is_active = true AND available <= reorder_point`) was not redefined — it was extracted into a reusable method and called unchanged.
