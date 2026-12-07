# v235 — Phase 3: Integration Verification Report

Date/time: 2026-12-04, 03:04 (Asia/Bangkok)

## Test environment

- **Database**: `cirrus_scratch_v235p2`, created fresh for this task, restored from `database/schema_dump_52(with_data).sql`, then every pending migration run through `1796185000000` (including the corrected controller code re-tested against it). Its identity was independently verified via `SELECT current_database()` through a raw `pg.Client` connection **before** any Nest/TypeORM code was ever invoked, per this task's own rule 6. Dropped at the end of this round.
- **Application process**: the actual, real `AppModule` (`apps/ems-api/src/app.module.ts`) — not a minimal stand-in module — booted in-process via `NestFactory.create(AppModule, { logger: false })`, with the same `enableCors`/`setGlobalPrefix('api/v1/ems')`/global `ValidationPipe`/`PostgresExceptionFilter` pipeline `main.ts` applies in production, bound to `127.0.0.1` on an OS-assigned ephemeral port (`app.listen(0, '127.0.0.1')`) — never the user's own development port (3000), and no existing process was touched.
- **Environment variables for this process only**: `DB_*` pointed at the scratch database above; `DEVICE_RECEIVER_ENABLED=false` (so the unrelated device-scans TCP listener never binds during this test); `SMTP_HOST`/`SMTP_PORT`/`SMTP_SECURE`/`SMTP_USER`/`SMTP_PASSWORD`/`SMTP_FROM` explicitly **unset** (matching this project's real `.env` today, to test the real "no crash" condition rather than a synthetic one); `JWT_SECRET` set to a fixed test-only value never used anywhere else.
- **HTTP client**: Node 24's built-in global `fetch`. **JWT minting**: `@nestjs/jwt`'s `JwtService`, already a project dependency, signing with the same secret the booted app was configured with.
- **No new dependency was installed.** `NestFactory` + global `fetch` + `JwtService` + the already-present `pg` driver were sufficient for genuine end-to-end HTTP+auth integration testing.

## 3.1 NestJS application integration

**Result: PASS.** The real `AppModule` (pulling in every feature module in the whole backend, not only Inventory) booted and began listening successfully, with `LowStockAlertsModule` registered as part of the real `InventoryModule` tree, `DashboardService` correctly injected across module boundaries, the scheduler registered, and — critically — **no startup crash despite zero SMTP configuration being present**. This was previously only a design argument (the lazily-failing transporter factory, added in the prior round); this round proves it empirically by actually triggering the real condition.

## 3.2 HTTP API integration

All 9 endpoints were exercised through the real pipeline (`low-stock-alerts-http.integration.spec.ts`, 15 tests, 15/15 passed after the Phase 2 correction):

| Check | Result |
|---|---|
| No `Authorization` header → 401 | ✅ |
| Valid token, missing `inventory.alerts.manage` → 403 | ✅ |
| Valid token, permission granted → 200/201 as documented | ✅ |
| Garbage/invalid token → 401, not 500 | ✅ |
| DTO validation (malformed email) → 400, via the real global `ValidationPipe` | ✅ |
| Database persistence (`POST /recipients` → row actually exists in Postgres afterward) | ✅ |
| Case-insensitive duplicate → 409, via the real `PostgresExceptionFilter` + unique index | ✅ |
| Not-found (`PATCH /recipients/:id` with a nonexistent id) → 404 | ✅ |
| Pagination query params (`?page=1&limit=5`) parsed correctly into the response | ✅ |
| `updatedBy` on `PATCH /settings` derived from the token, not the request body | ✅ |
| No SMTP credential or JWT secret present anywhere in any response body | ✅ |

Not every one of the 9 endpoints was independently exercised for every possible validation/error branch through HTTP specifically (e.g., `GET /items` and `GET /status`'s full response shape were checked for status code and basic structure, not every field) — the exhaustive behavioral coverage for those branches already exists in the 62 direct-service-call tests from the original round; Phase 3's purpose was to prove the HTTP-layer wiring itself (status codes, guard chain, validation pipe, exception filter), which direct method calls cannot see at all — and this is exactly where the one real defect (§ Phase 2) was found.

## 3.3 Scheduler integration

Tested via direct, real-transaction calls to `claimDueRun()`/`runTick()` against the live scratch database (`low-stock-alert.scheduler.integration.spec.ts`, 8/8 passed) — not through HTTP, since the scheduler is cron-triggered, not request-triggered; this is the correct tool for this specific question, matching this task's own "use controlled clocks or test hooks if needed" allowance.

- Disabled settings → `claimDueRun()` returns `false`, no execution. ✅
- `next_run_at` in the future → `false`. ✅
- `next_run_at` in the past, or `null` (never run) → `true`, and `last_run_at`/`next_run_at` are both correctly advanced. ✅
- `updateSettings()` with a new interval while enabled → `next_run_at` recomputed using the new interval immediately. ✅
- **Concurrent ticks**: two real, overlapping `claimDueRun()` calls issued via `Promise.all()` against the same live database connection pool — exactly one returns `true`; the `SELECT ... FOR UPDATE` row lock is what makes this deterministic, not a race won by chance (re-run multiple times across this and the prior round with the same result each time).
- A delivery failure after a successful claim: covered by the Phase 1 analysis (§1.6) and the existing "attachment generation failure prevents any automatic delivery" test — `next_run_at` stays advanced (by design, analyzed and accepted, not a defect), the episode/recipient state remains correctly untouched for the next cycle to pick up.

## 3.4 Email integration

**Real SMTP delivery: NOT TESTED.** No real SMTP credentials or explicit authorization to send a real test email were provided to this task, and rule 9 explicitly forbids contacting a real SMTP server without them. This is reported honestly as untested, not represented as passed.

**Controlled fake transport (what was actually tested, 11 tests across `low-stock-alert-email.service.spec.ts` and `low-stock-alerts-delivery.integration.spec.ts`, all passing)**:
- Message construction: `to`, `from` (from `LowStockAlertConfig.smtpFrom`), `subject`, `html` body, and both attachments passed to each `sendMail()` call — verified by inspecting the actual call arguments received by a hand-written fake transporter.
- PDF/CSV attachments: present with the correct `filename`/`contentType` on every call.
- Successful delivery: `{ success: true }`, logged `delivery_status = 'sent'`.
- Failed delivery: a thrown error from the fake transporter is caught and reported as `{ success: false, errorMessage }`, logged `delivery_status = 'failed'` with the real message persisted.
- Partial failure across multiple recipients: two recipients configured to fail, two to succeed, in the same run — each logged independently and correctly.
- Retry behavior: a previously-failed recipient is retried and succeeds on the next run; a previously-successful recipient is never attempted again (confirmed via exact call-count assertions on the fake transporter, not only log-row counts).

## 3.5 End-to-end business scenarios

All 8 scenarios, re-run this round against the fresh scratch database as part of the full suite:

| Scenario | Test file | Result |
|---|---|---|
| A — First low-stock transition opens an episode and sends | `low-stock-alerts-episodes.integration.spec.ts` | ✅ |
| B — Still low stock, no resend | same | ✅ |
| C — Partial failure, only failed retried | `low-stock-alerts-delivery.integration.spec.ts` | ✅ |
| D — Recovery closes the episode | `low-stock-alerts-episodes.integration.spec.ts` | ✅ |
| E — Low stock again opens a new episode | same | ✅ |
| F — Manual send reaches all active recipients, doesn't touch automatic state | `low-stock-alerts-delivery.integration.spec.ts` | ✅ |
| G — Report generation failure → no one is emailed | same (both the manual-send path and, added this/prior round, the automatic-scheduler path) | ✅ |
| H — No active recipients → accurate zero-delivery result, never falsely reported as successful | same | ✅ |

## Integration suite totals

`low-stock-alerts` + migration specs together, `--test-concurrency=1`, against `cirrus_scratch_v235p2`: **77/77 passed** (62 from the original implementation + controller-guard round, plus 15 new real-HTTP tests this round).

## Limitations

- Real SMTP delivery: NOT TESTED (no credentials/authorization provided — see §3.4).
- The real `AppModule` boot pulls in every other feature module in the backend (Attendance, Payroll, CRM, etc.) as a side effect of proving `LowStockAlertsModule` is correctly wired into the real tree; this is intentional (it is the only way to genuinely test "registered as part of the real app," not an isolated stand-in), and was judged safe because: `synchronize: false` always, the target database was independently verified as the disposable scratch database beforehand, and the process was closed (`app.close()`) immediately after each test file's assertions completed.
- Not every HTTP status/validation branch for every one of the 9 endpoints was re-tested through HTTP specifically; the exhaustive behavioral matrix already exists at the service layer (62 tests) and was not blindly re-run through HTTP for coverage's own sake once the HTTP-layer wiring itself (the one thing direct calls cannot see) was proven correct.
