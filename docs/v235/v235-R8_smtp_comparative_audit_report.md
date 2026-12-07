# v235-R8 — SMTP Mechanism Audit: Stock System vs. Cirrus EMS v235

**Read-only investigation and compatibility assessment. Nothing was implemented, modified, copied, or sent.**

## 1. Executive Summary

The Stock System (`stock-system/`) and EMS's v235 Low-Stock Email Alerts feature both already implement a working, independent low-stock email mechanism, built on the same underlying library (`nodemailer`, same major version `^10.x` in both projects) but with materially different configuration philosophy, recipient models, attachment formats, and failure-safety strategy. **None of Stock System's source code should be copied into EMS.** A small number of its **environment-variable values** are directly reusable (same SMTP server, same credentials — this is one organization's real mailbox either way), but EMS's own variable *names* differ from Stock System's, and EMS's existing architecture (database-managed recipients, episode-based duplicate prevention, PDF+CSV via Puppeteer, `@nestjs/schedule`) is already more capable than Stock System's for this specific feature's own stated requirements, and must not be replaced. The two systems' only point of genuine overlap is "both send email via SMTP using nodemailer" — everything built on top of that is intentionally different per each project's own design, and should stay that way.

## 2. Stock System SMTP Architecture

- **Core class**: `EmailSender` (`stock-system/backend/src/notifications/emailSender.ts`). Constructed once per process (`new EmailSender()`, no arguments in every real call site — `server.ts:104`, `jobs/check-low-stock.ts:22`, `scripts/send-test-email.ts:79`), reading SMTP configuration from `process.env` **at construction time**, not lazily.
- **Dual-transport design**: the constructor's `transport` field defaults to `'smtp'` if `process.env.SMTP_HOST` is set, otherwise `'file'` — nodemailer's own `streamTransport: true, buffer: true` mode, which writes a `.eml` file to disk (`EMAIL_EML_DIR`, default `./tmp/emails`) instead of contacting any server. This means **the application can never fail to "send" an email for lack of SMTP configuration** — it just writes a file locally instead. This is a fundamentally different safety strategy from EMS's (§8, §10).
- **Transporter lifecycle**: lazily created on first `sendMail()` call via `getTransporter()`, then cached on `this.transporter` and reused for every subsequent send from the same `EmailSender` instance — confirmed by direct reading of `emailSender.ts:64-89`, not assumed.
- **Authentication**: `auth` is passed to `nodemailer.createTransport()` only if `SMTP_USER` is set (`emailSender.ts:74-77`); if unset, `auth: undefined` is passed, which nodemailer accepts for an unauthenticated relay (e.g. a local dev SMTP catcher).
- **Sender address and display name**: `EMAIL_FROM` is used verbatim as the entire `from` field (`emailSender.ts:59,95`) — a single bare address string (default `'noreply@stock-system.local'`). There is **no separate display-name field or configuration** anywhere in Stock System's SMTP code; if a human-readable name is ever wanted in the `From:` header, it would have to be baked into the `EMAIL_FROM` value itself (e.g. `"Cirrus Marine Stock <noreply@stock-system.local>"`), which is not how it is currently set in `.env.example`. EMS's own `SMTP_FROM` is used the same way — a bare address, no separate display-name mechanism either — so this is a point of genuine parity between the two systems, not a difference.
- **No SMTP connection verification** (`transporter.verify()`) exists anywhere in this codebase — confirmed by a full-text search of `backend/src` for `.verify(` and `createTransport`; the only `.verify(` match found is an unrelated password-hash verification (`src/auth/password.ts`).
- **Orchestration**: `LowStockAlertService.checkAndDispatchAlerts()` (`services/low-stock-alert-service.ts`) — queries low-stock candidates, groups by warehouse-manager recipient, builds one Excel attachment and one Handlebars-rendered HTML+text email per recipient, calls `EmailSender.sendMail()` once per recipient, records a per-item delivery log row, and optionally creates an in-app `core.notifications` row (non-blocking on failure).
- **Scheduling**: `node-cron` (a plain cron library, not `@nestjs/schedule` — this project is Fastify-based, not Nest), registered once at server startup (`jobs/scheduler.ts`), cron expression read directly from `LOW_STOCK_ALERT_CRON` (default `'0 8 * * *'`, 8:00 AM, server process's own timezone — **no explicit `timezone` option is passed to `cron.schedule()`**, confirmed by reading `scheduler.ts` in full, so this is **not** guaranteed to be Asia/Bangkok unless the host OS/process timezone itself is set to it; this was not and could not be verified from source alone).

## 3. SMTP Environment Variable Reference Table

All variables below are either read directly from `process.env` in Stock System's source, or listed in its `.env.example` — both cases are marked, since the two sets are **not identical** (this is one of this audit's own required findings, not an assumption from the example file).

| Variable | Required? | Default | Type | Controls | Read in | Used directly by Nodemailer, or transformed? | Affects |
|---|---|---|---|---|---|---|---|
| `SMTP_HOST` | Optional (its *absence* is what selects file-transport mode) | none; absence → file transport | string | SMTP server hostname; also the trigger for `'smtp'` vs `'file'` transport mode | `emailSender.ts:45,57` | Used directly as `createTransport({ host })` | Transport selection, connection target |
| `SMTP_PORT` | Optional | `1025` (Mailpit/MailHog-style local dev default) | numeric string, coerced via `Number(...)` | SMTP connection port | `emailSender.ts:46` | Transformed (`Number()`) before use | Connection |
| `SMTP_SECURE` | Optional | `false` (any value other than the literal string `'true'`) | string `'true'`/other | Whether to connect with implicit TLS (SMTPS, typically port 465) vs. plaintext/STARTTLS (typically port 587) | `emailSender.ts:47` | Transformed (`=== 'true'`) before use | TLS |
| `SMTP_USER` | Optional | none; absence → `auth: undefined` (unauthenticated) | string | SMTP username | `emailSender.ts:49-51,74` | Used directly | Authentication |
| `SMTP_PASS` | Optional (only meaningful if `SMTP_USER` is set) | none | string, secret | SMTP password | `emailSender.ts:52-53,76` | Used directly | Authentication |
| `EMAIL_FROM` | Optional | `'noreply@stock-system.local'` | string (email) | `From:` header on every outgoing email | `emailSender.ts:59` | Used directly as `mailOptions.from` | Sender identity |
| `EMAIL_EML_DIR` | Optional | `./tmp/emails` (resolved against `process.cwd()`) | string (filesystem path) | Where `.eml` files are written when in file-transport mode | `emailSender.ts:58` | Not passed to Nodemailer at all — consumed by this class's own post-send file-write logic | Local-file delivery mode only; irrelevant when `SMTP_HOST` is set |
| `EMAIL_TRANSPORT` | **Present in `.env.example` but never read anywhere in source** — confirmed by a full-text search of every `.ts` file under `backend/` | n/a | n/a | **Nothing — dead configuration.** Transport mode is actually decided solely by whether `SMTP_HOST` is set (above), not by this variable's value | **Not read anywhere** | n/a | n/a |
| `ALERT_RECIPIENT_EMAIL` | **Read in source (`low-stock-alert-service.ts:98,105`) but absent from `.env.example`.** | none | string (email) | If set, **overrides every recipient's email address** for every dispatched alert — a global redirect, e.g. for a staging environment | `services/low-stock-alert-service.ts` | Used directly as the effective `to` | Recipients |
| `TEST_EMAIL_RECIPIENT` | **Read only by the manual test script (`scripts/send-test-email.ts:9`), absent from `.env.example`.** | `'test@example.com'` | string (email) | The `to` address for a manually-run, one-off test send — not used by the real application or scheduler at all | `scripts/send-test-email.ts` | Used directly | Recipients (test-script only) |
| `LOW_STOCK_ALERT_CRON` | Optional | `'0 8 * * *'` | cron expression string | Polling/trigger cadence for the automatic check | `jobs/scheduler.ts:24` | Not Nodemailer-related; passed to `node-cron` | Scheduling, not SMTP itself |
| `LOW_STOCK_ALERT_REPEAT_HOURS` | **Present in `.env.example` but never read anywhere in source** — confirmed by a full-text search; both real call sites (`server.ts:105`, `check-low-stock.ts:23`) either hardcode `24` or rely on the constructor's own hardcoded default (`24`), never this env var | n/a | n/a | **Nothing — dead configuration.** The duplicate-suppression repeat interval is always exactly 24 hours in the current source, regardless of this variable's value | **Not read anywhere** | n/a | n/a (also not SMTP itself, but included here since it was listed in the same `.env.example` block this task asked to inventory) |

**Secret-handling**: no password, token, or credential value was printed, copied, or inspected beyond confirming (via the above source reading, not by reading `.env` itself) which variable names exist and whether each appears to gate authentication. The real `stock-system/.env` file (if one exists in this environment) was not opened.

## 4. Actual Email Delivery Flow

Confirmed by direct source trace, `LowStockAlertService.checkAndDispatchAlerts()` → `EmailSender.sendMail()`:

1. Query all low-stock candidates (`repository.findLowStockCandidates()`).
2. For each candidate's warehouse(s), resolve the manager as the recipient; skip if that manager has email notifications disabled (a per-user preference check, confirmed in source — **not** verified to exist as a stored preference in EMS's own recipient model, which has no such per-recipient "channel preference" concept, only `isActive`).
3. Skip (unless `force`) if an alert for this exact `(item, manager)` pair was already sent within `LOW_STOCK_ALERT_REPEAT_HOURS`'s *intended* value — but since that variable is never actually read (§3), this check is always against a hardcoded 24 hours in the current source.
4. Group all of one recipient's pending items into a single bundle.
5. For each non-empty bundle: write `pending` delivery-log rows, build one Excel buffer (`buildLowStockExcel()`) and one Handlebars-rendered HTML+text pair (`renderLowStockEmail()`) from that bundle, then call `emailSender.sendMail({ to, subject, html, text, attachments: [oneExcelFile] })` exactly once.
6. On success: update the log rows to `sent`, optionally insert one in-app notification row.
7. On failure (either a thrown exception or `sendResult.success === false`): update the log rows to `failed` with the error message; no retry is attempted within the same run — the next scheduled run (or a manually `force`d one) re-evaluates eligibility from step 3 onward.

**Confirmed by source, not assumed**: every step above was read directly in `low-stock-alert-service.ts`; nothing here is inferred from documentation or comments alone.

## 5. Multiple-Recipient Behavior

- One `sendMail()` call **per recipient**, never one call with multiple `to` addresses and never CC/BCC — confirmed by the absence of any `cc`/`bcc` field anywhere in `emailSender.ts`'s `SendEmailOptions` interface or `low-stock-alert-service.ts`'s call site.
- Recipients are derived dynamically from warehouse-manager relationships at send time (not a stored, independently-manageable recipient list) — a materially different model from EMS's dedicated `inventory.low_stock_alert_recipients` table.
- The `ALERT_RECIPIENT_EMAIL` override (§3) replaces every resolved recipient with one fixed address when set — this exists in Stock System only; EMS has no equivalent override mechanism (its recipients are always exactly the active rows in its own recipients table).

## 6. Attachment Handling

- **One attachment per email**: a single `.xlsx` workbook (via `exceljs`), built fresh per recipient bundle from that recipient's own pending items only (`excelBuilder.ts`'s `buildLowStockExcel()`).
- Includes basic formula-injection mitigation (`sanitizeExcelCellValue()` — prefixes a leading `'` onto any cell value starting with `=`, `+`, `-`, or `@`) — a defensive measure EMS's own CSV generator does not have an equivalent for (EMS's CSV export has no sanitization against formula injection in the values it writes; this is a genuine difference worth flagging, though outside this audit's SMTP-specific scope to assess further).
- No PDF is produced anywhere in Stock System's low-stock flow — this is a materially different report format from EMS's PDF+CSV pair.
- Date/time in the Excel header and in the email body text is rendered via `Date.prototype.toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })` — a genuine Thai-locale-formatted string (e.g. `4/12/2569, 10:09:00` — Thai Buddhist-era year, confirmed by Node's own ICU behavior for the `'th-TH'` locale), not merely a UTC+7 numeric-offset label like EMS's own `formatBangkokTimestamp()` (introduced in `v235-R4`). This is a different, and in one sense more "locale-native," approach to the same Asia/Bangkok policy both systems share.

## 7. Error Handling and Retry Behavior

- `EmailSender.sendMail()` never throws — every path returns `{ success: boolean, ... }`, with `error` populated on failure (`emailSender.ts:130-136`). This exact shape and philosophy is **already identical** to EMS's own `LowStockAlertEmailService.sendReportEmail()` (`{ success: true } | { success: false, errorMessage }`) — both independently arrived at the same "never throw across this boundary" design.
- `LowStockAlertService.checkAndDispatchAlerts()` additionally wraps its own report-building and send call in a `try`/`catch`, so a thrown error from Excel/template generation is caught at that level and recorded as a failed delivery log — directly analogous to EMS's `sendManual()`/`runAutomaticCheck()`'s own `try`/`catch` around `reportService.generate()`.
- **No retry within a single run.** Retry is purely a function of the next scheduled run re-evaluating `LOW_STOCK_ALERT_REPEAT_HOURS` eligibility (currently hardcoded to 24h, per §3) — conceptually similar to EMS's own "a failed automatic log row has no `sent` row, so it's still pending next cycle" mechanism, but Stock System's suppression key is **time elapsed since last send**, not EMS's **episode-id-based** "has this exact episode already been successfully notified" key. These are genuinely different duplicate-prevention philosophies, not merely different implementations of the same one.
- Delivery results are recorded per-item, per-recipient, with status (`pending`/`sent`/`failed`) and the error message on failure — structurally very similar to EMS's own `low_stock_alert_logs` table, independently.

## 8. EMS v235 Existing SMTP Architecture

(Re-confirmed fresh this round, not carried forward from an older report — all three files below were re-read in full.)

- **Config**: `LowStockAlertConfig` (`low-stock-alert.config.ts`) — six required getters (`smtpHost`, `smtpPort`, `smtpSecure`, `smtpUser`, `smtpPassword`, `smtpFrom`), each throwing a clear error the moment it is read if its underlying env var is unset/empty. **No optional/defaulted SMTP variable exists in EMS at all** — a deliberately stricter model than Stock System's "everything optional, degrade to file/no-auth" approach.
- **Transporter construction**: `LowStockAlertsModule`'s own `useFactory` (`low-stock-alerts.module.ts:57-69`) builds the real `nodemailer.createTransport()` once, at module registration (NestJS's eager provider instantiation, i.e. at app bootstrap) — wrapped in `try`/`catch` specifically so a missing/invalid SMTP config at that moment produces a **stub transporter** (`sendMail()` always rejects with the same clear message) rather than crashing the whole application at startup. This is EMS's own answer to the exact same underlying problem Stock System solves differently (file-transport fallback) — EMS never silently "succeeds" by writing a local file; a missing SMTP config always surfaces as an honest, clearly-messaged failed delivery the first time anything tries to send.
- **Authentication**: always includes `auth: { user, pass }` — EMS has no unauthenticated-SMTP code path (Stock System does, via `auth: undefined` when `SMTP_USER` is unset).
- **No connection verification** (`transporter.verify()`) exists in EMS either — the two systems share this same gap.
- **Delivery**: `LowStockAlertEmailService.sendReportEmail()` — one `sendMail()` call per recipient, no CC/BCC, catches every error and returns `{ success, errorMessage? }`, never throws.
- **`.env.example`**: `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER=alerts@example.com`, `SMTP_PASSWORD=changeme`, `SMTP_FROM=alerts@example.com` — placeholder values only; confirmed none of these are real credentials.
- **Reports**: PDF (Puppeteer) + CSV (hand-written), both from the same in-memory item snapshot, attached together on every send.
- **Scheduling**: `@nestjs/schedule`'s `@Cron(CronExpression.EVERY_MINUTE)` polling a database-backed settings row for the actual, runtime-configurable interval — a fundamentally more dynamic design than Stock System's static, env-var-driven, restart-required cron expression.
- **Duplicate prevention**: episode-id-based, with a database-level partial unique index backstop — a stronger, two-layer guarantee than Stock System's time-elapsed check alone.

## 9. Side-by-Side Comparison

| Aspect | Stock System | EMS v235 |
|---|---|---|
| SMTP env var names | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` |
| Required vs. optional | All SMTP vars optional; absence degrades gracefully | All six required; absence fails clearly (deferred to send-time, not boot-time) |
| Missing-config behavior | Falls back to writing a local `.eml` file — "succeeds" without ever contacting a server | Stub transporter whose `sendMail()` always rejects with a clear error — "fails" honestly, never silently succeeds |
| Unauthenticated SMTP | Supported (`auth: undefined` if no user) | Not supported — `auth` always sent |
| Sender address source | `EMAIL_FROM` env var | `SMTP_FROM` env var (different name, same role) |
| Transporter reuse | Cached per `EmailSender` instance after first send | Built once at module registration, reused for the process lifetime |
| Connection pre-verification | None | None |
| Recipients | Derived from warehouse-manager relationships; one global override var | Dedicated, independently-managed database table |
| Multiple recipients | One `sendMail()` per recipient; no CC/BCC | One `sendMail()` per recipient; no CC/BCC — **identical pattern** |
| Attachment(s) | One `.xlsx` (via `exceljs`) | One PDF (via Puppeteer) + one CSV (hand-written) |
| Email body | Handlebars `.hbs` templates, HTML + plain text | Hand-written template-literal HTML string only, no plain-text part |
| Duplicate prevention | Time-elapsed-since-last-send (currently hardcoded 24h; its own env var is dead) | Episode-id match + a database partial unique index |
| Scheduling mechanism | `node-cron`, static cron expression from an env var (requires restart to change) | `@nestjs/schedule`, fixed polling cadence + a live, DB-backed, runtime-configurable interval |
| Thailand time display | `toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })` — genuine Thai-locale string | `Intl.DateTimeFormat` with `timeZone: 'Asia/Bangkok'` — numeric, dual-labeled (`+07:00 (Asia/Bangkok)`) |
| Error-handling philosophy at the SMTP boundary | Never throws; returns `{success, error?}` | Never throws; returns `{success, errorMessage?}` — **same philosophy, independently arrived at** |

## 10. Reuse and Compatibility Assessment

| # | Area | Classification | Rationale |
|---|---|---|---|
| 1 | SMTP environment **variable values** (the actual host/port/credentials, if the two systems are meant to share one real mailbox) | **REUSABLE WITH ADAPTATION** | The underlying SMTP server/account can be the same real-world mailbox for both systems if that's the organizational intent, but EMS's variable **names** differ (`SMTP_PASSWORD` vs `SMTP_PASS`; EMS also requires `SMTP_FROM` as a separate var, where Stock System calls the equivalent `EMAIL_FROM`) — values can be reused, names must be mapped, not copied verbatim. |
| 2 | SMTP transport configuration (`nodemailer.createTransport({...})` call shape) | **NOT REUSABLE** | EMS's version is already functionally equivalent for its own needs (always-authenticated, no file fallback, by design) and is deliberately stricter than Stock System's — copying Stock System's permissive/fallback logic into EMS would weaken an intentional safety property (EMS never silently "succeeds" without really sending). |
| 3 | Nodemailer initialization pattern | **ALREADY IMPLEMENTED IN EMS** | EMS already has its own working `createTransport()` call, same library, compatible version. Nothing to add. |
| 4 | Authentication and TLS settings | **NOT REUSABLE** | Stock System's optional/unauthenticated path is a deliberate difference, not a missing feature in EMS — EMS's "always require full credentials" stance matches its own config class's own stated design intent ("credentials have no sensible default"). |
| 5 | Sender identity configuration | **ALREADY IMPLEMENTED IN EMS** (`SMTP_FROM`) | Functionally equivalent to Stock System's `EMAIL_FROM`; only the name differs, and EMS's name is already fine as-is. |
| 6 | Multiple-recipient handling | **ALREADY IMPLEMENTED IN EMS**, and more fully — EMS has a dedicated recipients table; Stock System derives recipients implicitly from another domain concept (warehouse managers) | Copying Stock System's recipient-resolution logic into EMS would be a regression, not an improvement — EMS's own database-managed, independently-editable recipient list is strictly more flexible for this feature's own stated requirements. |
| 7 | Attachment handling | **NOT REUSABLE** | Different report format entirely (Excel vs. PDF+CSV); EMS's own report generator (Puppeteer + hand-written CSV) is already complete and was not asked to be changed. |
| 8 | Error handling | **ALREADY IMPLEMENTED IN EMS**, and structurally convergent with Stock System's own independently-written version (both: catch everything at the SMTP boundary, never throw, return a typed result) | No code to port — EMS's own `{success, errorMessage?}` shape already matches the spirit of Stock System's `{success, error?}` shape; nothing to learn or borrow here beyond the observation that both arrived at the same correct answer independently. |
| 9 | Logging and delivery tracking | **ALREADY IMPLEMENTED IN EMS**, and stronger — EMS's episode-id + partial-unique-index duplicate prevention is a two-layer (application + database) guarantee; Stock System's time-elapsed check is a single, application-layer-only guarantee with a currently-dead configuration knob (`LOW_STOCK_ALERT_REPEAT_HOURS`) | Nothing to port. If anything, Stock System's own time-elapsed mechanism would benefit from EMS's stronger pattern — but that is Stock System's own concern, not in this audit's scope to recommend changing. |
| 10 | SMTP connection verification | **NOT REUSABLE** (neither system has one to copy) | Stock System has no `transporter.verify()` call either — there is nothing here to reuse from Stock System because Stock System itself never implemented this. If EMS wants this capability, it would need to be newly written, not borrowed from Stock System's existing code. |

## 11. Recommended Integration Approach

**Do not copy any Stock System source file into EMS.** The only thing worth carrying across is the *value* of the real SMTP credentials, if and only if EMS and Stock System are intended to send through the same actual mailbox — and even then, only as configuration values, mapped onto EMS's existing variable names:

| EMS variable (already exists, required) | Stock System's equivalent concept | Mapping note |
|---|---|---|
| `SMTP_HOST` | `SMTP_HOST` | Same name; copy the value directly if sharing one mail server |
| `SMTP_PORT` | `SMTP_PORT` | Same name; copy the value directly |
| `SMTP_SECURE` | `SMTP_SECURE` | Same name, same `'true'`/other convention; copy directly |
| `SMTP_USER` | `SMTP_USER` | Same name; copy directly |
| `SMTP_PASSWORD` | `SMTP_PASS` | **Different name** — Stock System's `SMTP_PASS` value maps to EMS's `SMTP_PASSWORD` key, it is not a drop-in-identical variable name |
| `SMTP_FROM` | `EMAIL_FROM` | **Different name** — same role (the `From:` header address) |

No EMS source file needs to change to make this mapping work — EMS already reads exactly these six names from its own `.env`; only the **values** in EMS's own `.env` (never `.env.example`, and never actually edited by this audit) would need to be set by a human, to whatever real SMTP server this organization intends EMS to use. This is the entire "configuration" step; there is no code-level integration required at all, because EMS's SMTP-sending code is already complete and does not need anything from Stock System's own implementation.

**Must remain unchanged in EMS**: the recipients table and its management endpoints; the episode-based duplicate-prevention mechanism and its partial unique index; the PDF+CSV report generation; the `@nestjs/schedule`-based, database-polled scheduler; the always-authenticated transporter construction; the six-required-variable config validation. None of these should be replaced by or merged with any Stock System equivalent — they are different, independently-correct designs serving the same SMTP library underneath.

**Answering this task's explicit questions directly**:
- *Can the Stock System's SMTP configuration be copied into EMS?* Only its **variable values** (if sharing one real mailbox), never its source code — EMS's configuration code is stricter by design and already complete.
- *Which exact variables should be added to or mapped in the EMS `.env`?* None need to be *added* — EMS already has all six it needs. Only `SMTP_PASSWORD` (← Stock System's `SMTP_PASS` value) and `SMTP_FROM` (← Stock System's `EMAIL_FROM` value) require a name-to-name value mapping if the two systems share a mailbox; the other four map name-for-name.
- *Which source-code components, if any, should be reused?* None.
- *Which existing EMS components must remain unchanged?* All of them — see the paragraph above.
- *Can EMS continue using its existing database-managed recipient list and per-recipient delivery logs with the Stock System's SMTP configuration?* **Yes, unconditionally** — the recipient list and delivery logs are entirely independent of which SMTP server the transporter happens to point at. Changing the four-to-six SMTP env var *values* (never EMS's recipient/logging logic) has zero effect on EMS's own recipient management or logging behavior, because EMS's `LowStockAlertEmailService`/`LowStockAlertsService` never read any Stock-System-specific configuration at all — they only ever see whatever `Transporter` the module's own factory hands them.

## 12. Missing Information or Unverified Behavior

- Whether `stock-system`'s real `.env` (if one exists on this machine) currently has `SMTP_HOST` set at all (i.e., whether it is actually running in SMTP mode or file mode in practice) was **not checked** — this audit, per its own secret-handling rule, never opened `.env` itself, only `.env.example` and source code.
- Whether the two projects are intended to share one real mailbox, or use two separate ones, is a business decision not determinable from source code alone — this report's recommendation (§11) is conditional on that decision, not a claim about it.
- `node-cron`'s actual timezone behavior when no `timezone` option is passed to `cron.schedule()` was described as "the host process's own timezone" based on `node-cron`'s own documented default behavior, not verified by executing Stock System's scheduler in this audit (this task is read-only; no service was started).
- Whether Stock System's `ALERT_RECIPIENT_EMAIL`/`TEST_EMAIL_RECIPIENT` override variables are currently set in its real `.env`, and if so to what effect in its current deployment, was not checked (same secret-handling boundary as above).
- Real SMTP delivery was not tested from either codebase during this audit — this was explicitly out of scope ("Do not send real emails").

## 13. Exact Source File References for Every Important Finding

- `stock-system/.env.example` — full SMTP/alert variable block (§3).
- `stock-system/backend/src/notifications/emailSender.ts` — transporter construction, file/SMTP mode selection, auth handling, error handling (§2, §7).
- `stock-system/backend/src/services/low-stock-alert-service.ts` — recipient resolution, `ALERT_RECIPIENT_EMAIL` override, duplicate-suppression logic, dispatch flow, error handling (§3, §4, §5, §7).
- `stock-system/backend/src/jobs/scheduler.ts` — `LOW_STOCK_ALERT_CRON` usage, no explicit timezone option (§2, §12).
- `stock-system/backend/src/jobs/check-low-stock.ts` — standalone CLI invocation, confirms `24` hardcoded default (§3).
- `stock-system/backend/src/notifications/excelBuilder.ts` — Excel attachment generation, Thai-locale date formatting, formula-injection mitigation (§6).
- `stock-system/backend/src/notifications/templateRenderer.ts` — Handlebars template compilation (§6, §9).
- `stock-system/backend/scripts/send-test-email.ts` — `TEST_EMAIL_RECIPIENT` usage, confirms this variable is test-script-only (§3).
- `stock-system/backend/src/server.ts` — confirms eager `new EmailSender()`/`LowStockAlertService` construction and scheduler startup at boot (§2, §8).
- `stock-system/backend/package.json` — exact dependency versions (`nodemailer ^10.6.0`, `node-cron ^4.6.0`, `handlebars ^4.7.10`, `exceljs ^4.4.0`) (§9).
- `ems-backend/apps/ems-api/src/modules/inventory/low-stock-alerts/low-stock-alert.config.ts` — EMS's six required SMTP getters (§8).
- `ems-backend/apps/ems-api/src/modules/inventory/low-stock-alerts/low-stock-alerts.module.ts` — EMS's lazy-failing transporter factory (§8).
- `ems-backend/apps/ems-api/src/modules/inventory/low-stock-alerts/low-stock-alert-email.service.ts` — EMS's `sendReportEmail()` (§8).
- `ems-backend/.env.example` — EMS's own SMTP variable block, placeholder-only values confirmed (§8).

---

**No source file, `.env`, `.env.example`, or configuration file in either project was modified. No files were copied between projects. No database was connected to or modified. No dependency was installed or updated. No real email was sent. No Git operation was performed.**
