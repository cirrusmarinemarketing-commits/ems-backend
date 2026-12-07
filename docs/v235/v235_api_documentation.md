# v235 — Low-Stock Email Alerts API Documentation

**Rebuilt for v235-R7** directly from the current source code (not copied from the prior version of this document) — the controller, DTOs, entities, service, guards, and global pipeline were each re-inspected, and several response/error shapes below were empirically confirmed by constructing the real exception classes this code actually throws (not inferred from memory). Where this document's prior version differed from current behavior, the difference is called out explicitly rather than silently carried forward.

## 1. API base path and authentication model

- **Base path**: every route below is mounted under the application's global prefix, `api/v1/ems` (set in `main.ts`), plus the controller's own path, `inventory/low-stock-alerts`. The full path for "list recipients," for example, is `GET /api/v1/ems/inventory/low-stock-alerts/recipients`. The route tables below show the path **without** the global prefix, matching the module's own `@Controller('inventory/low-stock-alerts')` decorator and this document's own endpoint-numbering list.
- **Authentication**: every one of the 9 endpoints requires `@UseGuards(JwtAuthGuard, PermissionGuard)`, applied individually on each controller method (not hoisted to the class) — `PermissionGuard` reads its required-permission metadata per-handler only, so a class-level decorator would be silently unenforced; this codebase's own convention, and the reason every route below repeats both guards explicitly.
  - `JwtAuthGuard` requires `Authorization: Bearer <token>`. Missing header, invalid/expired token, a token carrying a non-empty `type` claim (e.g. an SSO handoff token), a deleted user, a deactivated account, or a token issued before the account's last logout — all are rejected with **401**, body `{"message": "<reason>", "error": "Unauthorized", "statusCode": 401, "errorCode": "AUTHENTICATION_REQUIRED"}` (reason varies: `"Missing bearer token"`, `"Invalid or expired token"`, `"Invalid token payload"`, `"User no longer exists"`, `"This account has been deactivated"`).
  - `PermissionGuard` then requires the authenticated user to hold the `inventory.alerts.manage` permission (see §2). Missing it is rejected with **403**, body `{"message": "Missing permission: inventory.alerts.manage", "error": "Forbidden", "statusCode": 403, "errorCode": "PERMISSION_DENIED"}`.

## 2. Permission model for `inventory.alerts.manage`

- A single permission code, `inventory.alerts.manage`, gates every one of the 9 endpoints — there is no finer-grained split (e.g. no separate read-only permission).
- Seeded by migration `1796185000000-LowStockAlertsModule` with `domain = 'shared'` — this permission's enforcement does not depend on an account's office/field access scope.
- The migration grants this permission to **zero roles**. It must be assigned to a role through the existing role-management flow after migration, by a human — nothing in this feature auto-grants it, and nothing in this task re-grants it.
- Internally, `core.permissions.action` records this permission as `'update'` (the closest existing enum value to "manage" — `core.permission_action` has no literal `manage` value); this is schema bookkeeping only and has no runtime effect. Runtime authorization checks the `code` column (`'inventory.alerts.manage'`) exclusively, via `PermissionsService.assertPermission()`.

## 3. Recipient management rules

- A recipient is `{ id, email, isActive, createdAt, updatedAt }` (table `inventory.low_stock_alert_recipients`).
- Email uniqueness is **case-insensitive**, enforced by a database unique index on `lower(email)` — `Ops@Example.com` and `ops@example.com` collide.
- `isActive` defaults to `true` on creation if omitted. Only active recipients (`isActive = true`) ever receive a manual or automatic send; an inactive recipient's historical log rows are retained.
- There is no delete endpoint — a recipient is deactivated (`PATCH` with `isActive: false`), never removed, preserving its delivery-log history (`low_stock_alert_logs.recipient_email` is a plain text column, not a foreign key, so it survives independently of the recipient row's own lifecycle either way).

## 4. Settings management rules

- A singleton row (`inventory.low_stock_alert_settings`), seeded once by the migration at a fixed, well-known id — there is no create/delete endpoint for settings, only `GET`/`PATCH` against this one row.
- Fields: `isEnabled` (boolean, default `false`), `intervalValue` (integer ≥ 1, default `1`), `intervalUnit` (`'minute' | 'hour' | 'day'`, default `'day'`), `timezone` (fixed, see §5), `lastRunAt`/`nextRunAt` (nullable timestamps, scheduler-managed), `updatedAt`, `updatedBy` (nullable uuid, the user id of the last `PATCH` caller — derived from the authenticated token via `@CurrentUser()`, never trusted from the request body).
- `PATCH /settings` accepts a **partial** update — any field omitted keeps its current value. Whenever the request results in `isEnabled = true` (either because the request sets it, or because it was already `true` and the request didn't change it), `nextRunAt` is recomputed as `now + intervalValue(intervalUnit)` — so changing the interval while enabled takes effect immediately on the next scheduler tick, not on whatever cadence the previous interval had already scheduled.

## 5. Fixed timezone policy: `Asia/Bangkok`

- The system timezone is permanently `Asia/Bangkok` and is **not** user-configurable. This was corrected in `v235-R4` (see Remaining Limitations' note on prior-version differences below):
  - `settings.timezone` is present and returned by `GET /settings`, but can only ever hold the literal value `'Asia/Bangkok'` — `PATCH /settings` rejects any other value with **400** (`"timezone is fixed to Asia/Bangkok and cannot be changed"`); omitting it, or sending it as `'Asia/Bangkok'` itself, is accepted (the latter as a harmless no-op — the service never writes this column).
  - This field has **no effect on scheduling arithmetic** — `nextRunAt` is always computed as an absolute-instant duration (`now + interval`), which is timezone-invariant by construction, not a "reset at local midnight" calculation. The field exists only to record and re-affirm the fixed policy value, not to configure behavior.
  - The one human-facing generated timestamp in this feature — the PDF report's "Generated:" line — renders in Thailand local time, unambiguously labeled with both the numeric offset and the IANA zone name, e.g. `2026-12-04 10:09:00 +07:00 (Asia/Bangkok)` (`low-stock-alert-report.service.ts`'s `formatBangkokTimestamp()`).
  - Every other timestamp this API returns in JSON (`createdAt`, `updatedAt`, `sentAt`, `lastRunAt`, `nextRunAt`, etc.) is a standard ISO-8601 UTC string (e.g. `"2026-12-04T03:09:00.000Z"`) — this codebase's one existing, system-wide JSON timestamp convention, unchanged by this feature. Clients must convert to Asia/Bangkok for display themselves if needed; the API does not pre-convert these fields.

## 6. Low-stock item selection and threshold behavior

- "Low stock" is **not** redefined by this feature — it delegates entirely to the existing `DashboardService.getLowStockItems()` query, extracted (not rewritten) from the Inventory dashboard.
- An item is low-stock when it is `is_active = true` **and** `COALESCE(available_balance, 0) <= reorder_point` (`<=`, not `<` — a reorder point of 0 still participates correctly). Available balance is `inventory.part_balances_available`, already net of active stock reservations.
- `GET /items` returns this exact, live result set: `{ partId, description, stockCode, available, reorderPoint }[]` — `available` and `reorderPoint` are returned as numeric-looking **strings** (`::text`-cast in SQL), not JSON numbers; no unit suffix is appended.

## 7. Manual email sending behavior

- `POST /send` queries the current low-stock item set fresh at call time, builds one PDF+CSV report from that exact snapshot, and emails it to **every currently active recipient**, unconditionally — no "already notified" filtering (unlike the automatic path, §9).
- It is completely independent of automatic scheduling and episode state: it never reads or writes `low_stock_alert_states`, never touches `nextRunAt`/`lastRunAt`, and logs each delivery attempt with `alertType = 'manual'`, a value the automatic path's own eligibility query never looks at. A manual send can be repeated at will and never suppresses or is suppressed by any automatic alert.
- If report generation itself fails (e.g. a PDF-rendering error), **no email is sent to anyone**, and the response reports `reportGenerationStatus: "failed"` with `successfulDeliveries: 0, failedDeliveries: 0` — a generation failure is distinguished from a delivery failure.
- If there are zero active recipients, the response correctly reports `totalRecipients: 0, successfulDeliveries: 0, failedDeliveries: 0, reportGenerationStatus: "success"` — never falsely reported as a failure.

## 8. Automatic scheduler behavior

- `LowStockAlertScheduler.tick()` polls every minute (`@Cron(CronExpression.EVERY_MINUTE)`) — this fixed cadence is only the *polling* frequency, never the alert interval itself.
- Each tick calls `claimDueRun()`, which — inside one database transaction holding `SELECT ... FOR UPDATE` on the singleton settings row — checks `isEnabled` and whether `nextRunAt` is null or in the past; if due, it atomically advances `lastRunAt`/`nextRunAt` by the **current, live** `intervalValue`/`intervalUnit` before releasing the lock. This row lock is what makes two concurrent ticks (or two app instances) agree on exactly one winner for a given due cycle.
- Only if `claimDueRun()` returns `true` does `runAutomaticCheck()` actually run: it transitions episode state (§9) unconditionally, then — only for active recipients who still have at least one genuinely new pending item — builds one shared report and sends.
- A delivery failure inside an already-claimed run does **not** roll back the claim: `nextRunAt` stays advanced, delaying (not losing) the next attempt by up to one configured interval; the underlying low-stock/episode state is untouched by the failed attempt and is correctly picked up again on the next due cycle.

## 9. Episode creation, recovery, duplicate prevention, and retry behavior

- `inventory.low_stock_alert_states` holds one row per item, tracking whether it is currently low-stock and, if so, a stable `episodeId` (a plain `uuid`, not a separate "episodes" table).
- An item transitioning from not-low-stock (or never tracked) to low-stock opens a **new** episode (`isLowStock = true`, a fresh `episodeId`, `episodeStartedAt = now`). Recovery is detected independently — every item still marked `isLowStock = true` in the database that is *not* in the current low-stock result set is closed (`isLowStock = false`, `recoveredAt = now`) — not only by diffing within one query's result set.
- Duplicate-prevention for **automatic** sends is enforced at two layers: application logic (a recipient is only "pending" for an item if no prior successful automatic log exists for that exact `(item, current episode, recipient)` triple) and, as a database-level backstop, a partial unique index on `low_stock_alert_logs (item_id, episode_id, recipient_email) WHERE alert_type = 'automatic' AND delivery_status = 'sent'`.
- Retry is automatic and implicit: a previously **failed** automatic attempt for a given `(item, episode, recipient)` has no "sent" row, so it is still "pending" on the next cycle and is attempted again; a previously **successful** one is never retried. This applies per-recipient — a partial failure across multiple recipients in the same run retries only the ones that failed.
- A new low-stock episode after recovery is treated as entirely new: an old episode's "already notified" history never suppresses notification for the new episode.

## 10. PDF and CSV report generation

- Both attachments are generated from the exact same in-memory item snapshot in a single call (`LowStockAlertReportService.generate()`) — there is no risk of the PDF and CSV disagreeing about what was low-stock at send time, for either the manual or automatic path.
- **PDF**: rendered via Puppeteer (an already-installed, previously-unused dependency — no new dependency was added for this feature). Columns: Stock Code, Description, Available Stock, Reorder Point. Header shows total item count and the Bangkok-local, dual-labeled "Generated:" timestamp (§5).
- **CSV**: hand-written (no library), UTF-8 with a BOM prefix (for correct Thai-text rendering in Excel), RFC 4180 quoting/escaping, header row `Stock Code,Description,Available Stock,Reorder Point`. Numeric fields are bare numeric strings, no appended unit.
- If generation of either attachment throws, the whole `generate()` call rejects — the caller never has a partial PDF-without-CSV (or vice versa) to accidentally use. For the automatic path, this failure propagates out of `runAutomaticCheck()` and is logged by the scheduler; no delivery attempt (and no log row) is made for that cycle. For the manual path, `sendManual()` catches this specific failure and reports it cleanly (§7) rather than letting it propagate as a 500.

## 11. Pagination and sorting rules

- Only `GET /logs` is paginated. Query params: `page` (integer ≥ 1, default `1`), `limit` (integer, 1–100, default `20`). Both are coerced from query-string strings to numbers by the global `ValidationPipe`'s `transform: true`.
- Response shape: `{ data: LowStockAlertLog[], pagination: { page, limit, total, totalPages } }`, sorted `created_at DESC` (newest first).
- `GET /recipients` returns the full, unpaginated list, sorted `created_at DESC`. `GET /items` returns the full, unpaginated low-stock result set, sorted by item description (inherited unchanged from `DashboardService.getLowStockItems()`).

## 12. Error response format

The global `ValidationPipe` (`whitelist: true, forbidNonWhitelisted: true, transform: true`) and a global `PostgresExceptionFilter` are applied to every route in the whole application, not specific to this module. Confirmed response shapes (constructed directly against the real exception classes this code throws, not inferred):

| Condition | Status | Body shape |
|---|---|---|
| Missing/invalid/expired token, deactivated account, etc. | 401 | `{"message": "<reason>", "error": "Unauthorized", "statusCode": 401, "errorCode": "AUTHENTICATION_REQUIRED"}` |
| Missing `inventory.alerts.manage` | 403 | `{"message": "Missing permission: inventory.alerts.manage", "error": "Forbidden", "statusCode": 403, "errorCode": "PERMISSION_DENIED"}` |
| DTO validation failure (unknown field, wrong type, failed constraint) | 400 | `{"message": ["<one message per failed field>"], "error": "Bad Request", "statusCode": 400, "errorCode": "VALIDATION_FAILED"}` |
| Malformed UUID in a `:id` path param (Postgres `22P02`) | 400 | `{"message": "Invalid id format", "error": "Bad Request", "statusCode": 400}` (no `errorCode` — this path does not go through the `ValidationPipe`) |
| Recipient not found (`PATCH /recipients/:id`) | 404 | `{"message": "Low-stock alert recipient <id> not found", "error": "Not Found", "statusCode": 404}` |
| Duplicate email (case-insensitive, `POST /recipients`) | 409 | `{"message": "<raw Postgres unique-violation message, including the constraint name>", "error": "Conflict", "statusCode": 409}` — this is the actual current behavior: the raw database error text is passed through unmodified by `rethrowDbError()`, not rewritten into a clean, user-facing sentence. Documented as-is, per this task's "document current code, not prior assumptions" instruction. |
| Any other unhandled `QueryFailedError` | 500 | `{"statusCode": 500, "message": "Internal server error", "errorCode": "INTERNAL_SERVER_ERROR"}` |

## 13. Important operational limitations

- **SMTP has not yet been configured.** The six `SMTP_*` environment variables are unset in this project's real `.env` as of this writing.
- **Real SMTP delivery has not been tested** anywhere in this feature's development. All delivery-path tests use a hand-written fake `Transporter` injected via dependency injection — a deliberate, documented testing boundary, never a mock of this feature's own code.
- **Automatic email delivery is not verified operationally** — the scheduler, episode tracking, and claim-locking logic are verified by integration tests against a scratch database, but no real end-to-end automatic send to a real mailbox has occurred.
- **The settings timezone is fixed to `Asia/Bangkok`** and is actively guarded against any other value (§5) — this is confirmed current behavior, not a future intention.
- **Manual send does not modify automatic episode state or scheduling** — confirmed still true in the current source (`sendManual()`'s own code reads no `low_stock_alert_states` row and writes none; it reads but never writes `nextRunAt`/`lastRunAt`).
- The app boots successfully even with zero SMTP configuration present — the email transporter's construction failure is deferred to actual-send-time (a clear error at that point), not app-start-time, specifically so a missing SMTP config cannot crash the whole backend.

---

# Endpoint Reference

All 9 routes require `Authorization: Bearer <token>` and the `inventory.alerts.manage` permission. Full path = `/api/v1/ems/inventory/low-stock-alerts/<path below>`. Error responses below reference §12's table by condition name; only endpoint-specific error conditions are repeated per-endpoint.

## 1. `GET /inventory/low-stock-alerts/recipients`

**Purpose**: list all configured alert recipients (active and inactive), newest first.
**Path/query parameters**: none. **Request body**: none.
**Success**: `200 OK`.
**Response body**: `LowStockAlertRecipient[]`.

```json
[
  {
    "id": "b6f1a2c0-1111-4a2b-9c3d-0123456789ab",
    "email": "alerts@example.com",
    "isActive": true,
    "createdAt": "2026-12-04T03:00:00.000Z",
    "updatedAt": "2026-12-04T03:00:00.000Z"
  }
]
```

**Errors**: 401, 403 (see §12).

## 2. `POST /inventory/low-stock-alerts/recipients`

**Purpose**: add a new alert recipient.
**Request body** (`CreateLowStockAlertRecipientDto`):

| Field | Type | Required | Constraints | Default |
|---|---|---|---|---|
| `email` | string | yes | must be a valid email (`@IsEmail()`) | — |
| `isActive` | boolean | no | — | `true` |

```json
{ "email": "alerts@example.com" }
```

**Success**: `201 Created` (Nest's default for `@Post()` — this endpoint genuinely creates a resource, unlike `/send`, §8 of the endpoint reference below).
**Response body**: the created `LowStockAlertRecipient` (same shape as §1's array elements).
**Errors**: 401, 403, 400 (malformed email, or any unrecognized body field — `whitelist`/`forbidNonWhitelisted`), 409 (case-insensitive duplicate email, see §12).

## 3. `PATCH /inventory/low-stock-alerts/recipients/:id`

**Purpose**: update a recipient's email and/or active status.
**Path parameters**: `id` (uuid).
**Request body** (`UpdateLowStockAlertRecipientDto`), both optional, partial update:

| Field | Type | Required | Constraints |
|---|---|---|---|
| `email` | string | no | must be a valid email if present |
| `isActive` | boolean | no | — |

```json
{ "isActive": false }
```

**Success**: `200 OK`. **Response body**: the updated `LowStockAlertRecipient`.
**Errors**: 401, 403, 400 (malformed email, unrecognized field, or malformed `:id` — see §12), 404 (`id` does not exist).

## 4. `GET /inventory/low-stock-alerts/settings`

**Purpose**: read the current (singleton) alert settings.
**Success**: `200 OK`. **Response body**: `LowStockAlertSettings`.

```json
{
  "id": "00000000-0000-0000-0000-0000a2350001",
  "isEnabled": false,
  "intervalValue": 1,
  "intervalUnit": "day",
  "timezone": "Asia/Bangkok",
  "lastRunAt": null,
  "nextRunAt": null,
  "updatedAt": "2026-12-04T03:00:00.000Z",
  "updatedBy": null
}
```

**Errors**: 401, 403.

## 5. `PATCH /inventory/low-stock-alerts/settings`

**Purpose**: update alert settings (enable/disable automatic sending, change the interval). `updatedBy` is always set server-side from the authenticated caller — it is not a request field.
**Request body** (`UpdateLowStockAlertSettingsDto`), all optional, partial update:

| Field | Type | Required | Constraints | Default behavior if omitted |
|---|---|---|---|---|
| `isEnabled` | boolean | no | — | keeps current value |
| `intervalValue` | integer | no | `>= 1` | keeps current value |
| `intervalUnit` | string | no | one of `minute`, `hour`, `day` | keeps current value |
| `timezone` | string | no | must be exactly `'Asia/Bangkok'` if present — any other value is rejected 400 | keeps current value (always `'Asia/Bangkok'`) |

```json
{ "isEnabled": true, "intervalValue": 6, "intervalUnit": "hour" }
```

**Success**: `200 OK`. **Response body**: the updated `LowStockAlertSettings` (same shape as §4). If the result has `isEnabled: true`, `nextRunAt` is recomputed from this call's moment forward (§4 above).
**Errors**: 401, 403, 400 (invalid `intervalUnit`, non-positive `intervalValue`, unsupported `timezone`, or any unrecognized field — see §12).

## 6. `GET /inventory/low-stock-alerts/items`

**Purpose**: list the current low-stock items (live query, not cached) — the exact set the next manual or automatic send would include right now.
**Success**: `200 OK`. **Response body**: array of `{ partId, description, stockCode, available, reorderPoint }` (§6 above).

```json
[
  { "partId": "a1b2c3d4-0000-4000-8000-000000000001", "description": "Standard Bolt M8", "stockCode": "SC-001", "available": "2.000", "reorderPoint": "5.000" }
]
```

**Errors**: 401, 403.

## 7. `GET /inventory/low-stock-alerts/logs`

**Purpose**: paginated history of every delivery attempt (manual and automatic, successful and failed).
**Query parameters**: `page` (integer ≥ 1, default 1), `limit` (integer 1–100, default 20).
**Success**: `200 OK`.

```json
{
  "data": [
    {
      "id": "c1d2e3f4-0000-4000-8000-000000000001",
      "itemId": "a1b2c3d4-0000-4000-8000-000000000001",
      "episodeId": "e1f2a3b4-0000-4000-8000-000000000001",
      "recipientEmail": "alerts@example.com",
      "alertType": "automatic",
      "deliveryStatus": "sent",
      "sentAt": "2026-12-04T03:05:00.000Z",
      "errorMessage": null,
      "createdAt": "2026-12-04T03:05:00.000Z"
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

**Errors**: 401, 403, 400 (`page`/`limit` out of range or non-integer — see §12).

## 8. `POST /inventory/low-stock-alerts/send`

**Purpose**: manually send the current low-stock report to every active recipient right now, independent of automatic scheduling (§7 above).
**Request body**: none.
**Success**: **`200 OK`** — not 201: this is an action/command endpoint returning a summary, not a resource-creation endpoint; `@HttpCode(200)` is explicitly set on this one handler (corrected in an earlier round after a real-HTTP test caught Nest's `@Post()` 201 default here — see `v235_error_correction_report.md`).
**Response body** (`ManualSendResult`):

```json
{ "totalRecipients": 1, "successfulDeliveries": 1, "failedDeliveries": 0, "reportGenerationStatus": "success" }
```

Field notes: `reportGenerationStatus` is `"failed"` only when PDF/CSV generation itself threw (§10) — in that case `successfulDeliveries`/`failedDeliveries` are both `0` and no email was attempted. `totalRecipients` is the active-recipient count regardless of generation outcome.
**Errors**: 401, 403.

## 9. `GET /inventory/low-stock-alerts/status`

**Purpose**: an operational snapshot — current settings, how many items are in an open low-stock episode, recipient counts, and delivery-log totals by status.
**Success**: `200 OK`.

```json
{
  "settings": {
    "id": "00000000-0000-0000-0000-0000a2350001",
    "isEnabled": false,
    "intervalValue": 1,
    "intervalUnit": "day",
    "timezone": "Asia/Bangkok",
    "lastRunAt": null,
    "nextRunAt": null,
    "updatedAt": "2026-12-04T03:00:00.000Z",
    "updatedBy": null
  },
  "openLowStockEpisodes": 1,
  "recipients": { "total": 2, "active": 1 },
  "deliveryLogCounts": { "pending": 0, "sent": 1, "failed": 0 }
}
```

No SMTP credential, token, or other secret appears anywhere in this response — confirmed by direct inspection of `getStatus()`'s return shape (§9 above) and by a real-HTTP test asserting on the actual response body.
**Errors**: 401, 403.
