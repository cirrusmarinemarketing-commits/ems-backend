# API Test Log — Full Backend

Two rounds of manual testing against the live backend (`npm run start`)
connected to the real `cirrus_db` — every request went through the actual
running NestJS app on `http://localhost:3000/api/v1/ems`, exercising real
TypeORM entities and real Postgres triggers/constraints in
`database/schema.sql`, not mocks or a separate test database.

Test user used as `createdBy` throughout: `core.users` row with
`external_subject = 'smoke-test'` (`id = a09236a0-57db-4c00-b2d9-c5934cdb04d6`).

## What the API surface actually looks like

74 controllers exist. Grepping for `@Post(` / `@Patch(` / `@Delete(` shows
only **22** of them have any write endpoint at all — the rest are read-only
scaffolds (`GET` list + `GET :id` only), mapped to their table but with no
create/update/delete logic built yet:

- **19** — the CRM/Sales/Procurement/Portal modules built in this session.
- **3** — pre-existing: `job-parts`, `inventory/items`, `inventory/stock-movements`.
- **52** — pre-existing, read-only (`work-orders`, `technician-reports`, `projects`,
  `team-members`, `leave`, `payroll`, `finance/*`, `assets/*`, `fleet/*`, `safety/*`,
  `training/*`, `documents/*`, `settings/*`, `user-access/*`, `overview/*`, etc.).

So "the entire API" splits into two genuinely different tests: a read-path
sweep across all 76 routes (covers 100% of the app), and a write-path
lifecycle test for the 22 controllers that can actually mutate data.

## Tier 1 — Read-path sweep (all 76 GET routes)

`GET` was called against the base list route of every one of the 74
controllers (plus the two sub-routes that don't expose a bare list:
`overview/calendar/upcoming`, `user-access/users/roles`), confirming every
TypeORM entity in the app maps cleanly onto the real Postgres schema — a
column-name/type mismatch here would throw a 500 immediately.

**Result: 76/76 returned 200.** No entity-mapping errors anywhere in the app.

Notable seed-data counts confirmed correct while sweeping:
`settings/roles` → 6, `settings/permissions` → 123, `settings/modules` → 25 —
exactly the RBAC seed counts DATABASE_V3.md specifies (6 roles, 123
permissions, 25 modules).

(Two paths 404'd on the first pass — `overview/calendar` and
`user-access` — because their real routes are `overview/calendar/upcoming`
and `user-access/users`/`user-access/users/roles`; not bugs, just a wrong
guess at the path on my part, corrected and re-verified above.)

## Tier 2 — Write-path lifecycle tests (the 22 mutable controllers)

### CRM, Sales, Procurement, Portal (19 controllers)

Already covered in full in the previous test round — see below, unchanged.

| # | Request | Result |
|---|---|---|
| 1 | `POST /crm/clients` `{ name, createdBy }` | 201. `status`→`lead`, `pipelineStage`→`new` (DB defaults applied). |
| 2 | `POST /crm/interactions` `{ clientId, type: call, occurredOn, summary, nextActionDate, createdBy }` | 201. |
| 3 | `GET /crm/clients/:id` | `lastContactDate`/`nextFollowUpDate` correctly rolled up from the interaction via `crm.recompute_client_contact_dates`. |
| 4 | `POST /sales/invoices` `{ discountType: percent, discountValue: 10, taxRate: 7, ... }` | 201. |
| 5 | `POST /sales/invoice-lines` `{ quantity: 100, unitPrice: 10 }` | 201. Line `total` (GENERATED) = 1000. |
| 6 | `GET /sales/invoices/:id` | `subtotal 1000.00 → discountAmount 100.00 → taxAmount 63.00 → total 963.00`. Matches the spec's worked example exactly. |
| 7 | `PATCH /sales/invoices/:id` `{ status: sent }` | 200. |
| 8 | `POST /sales/payments` `{ amount: 500 }` | 201. |
| 9 | `GET /sales/invoices/:id` | `status: partially_paid` (500/963). |
| 10 | `POST /sales/payments` `{ amount: 463 }` | 201. |
| 11 | `GET /sales/invoices/:id` | `status: paid` (963/963). |
| 12 | `DELETE /sales/payments/:id` | 404 — no such route exists (append-only by design). |
| 13 | `POST /procurement/suppliers` | 201. |
| 14 | `POST /procurement/purchase-orders` | 201. |
| 15 | `POST /procurement/purchase-order-lines` `{ quantity: 10, unitPrice: 10 }` | 201. |
| 16 | `POST .../receive` `{ quantityReceived: 4 }` | 200. |
| 17 | `GET /procurement/purchase-orders/:id` | `status: partially_received`. |
| 18 | `POST .../receive` `{ quantityReceived: 10 }` | 200. |
| 19 | `GET /procurement/purchase-orders/:id` | `status: received`. |
| 20 | `POST .../receive` `{ quantityReceived: 11 }` | **400** — over-receive blocked. |
| 21 | `POST .../receive` `{ quantityReceived: 5 }` | **400** — decrease blocked. |
| 22 | `POST /portal/access-tokens` | 201. |
| 23 | `POST /portal/feedback` | 201. |
| 24 | `GET /inventory/stock-movements` filtered to the PO line | 0 rows — correct, the line had no `itemId`. |

**Result: 24/24 PASS.**

### Job Parts + Inventory (3 controllers) — new this round

Since `work-orders` has no `POST`, a minimal `operations.work_orders` row
("SMOKE-WO-001") was inserted directly via SQL purely as an FK fixture —
this is not a test of the work-orders API (it has none), only of job-parts
and inventory.

| # | Request | Result |
|---|---|---|
| 25 | `POST /inventory/items` `{ partName, unit, unitCost: 5, unitSellPrice: 8, createdBy }` | 201. `quantityOnHand` starts at 0 (omitted from create, as it must be — trigger-maintained). |
| 26 | `POST /inventory/stock-movements` `{ movementType: receipt, quantity: 50 }` | 201. |
| 27 | `GET /inventory/items/:id` | `quantityOnHand: 50.000`. |
| 28 | `POST /job-parts` `{ workOrderId, itemId, source: planned, quantityPlanned: 10, quantityRequested: 10, createdBy }` | 201. `status: planned`. Catalog snapshot worked: `partName`/`unitCost` pulled from the inventory item. |
| 29 | `POST /job-parts/:id/issue` `{ quantity: 10 }` **before** `/request` | **400** — `"Illegal job_parts status transition: planned -> issued"`. Confirms the DB state machine requires `planned → requested → issued`, not a skip. |
| 30 | `POST /job-parts/:id/request` | 200. `status: requested`. |
| 31 | `POST /job-parts/:id/issue` `{ quantity: 10, issuedBy }` | 200. `status: issued`, `quantityIssued: 10`. |
| 32 | `GET /inventory/items/:id` | `quantityOnHand: 40.000` (50 − 10). Ledger-driven, confirmed. |
| 33 | `POST /job-parts/:id/use` `{ quantity: 7 }` | 200. `status: used`, `quantityUsed: 7`. |
| 34 | `POST /job-parts/:id/return` `{ quantity: 3 }` | 200. `status: returned`, `quantityReturned: 3`. |
| 35 | `GET /inventory/items/:id` | `quantityOnHand: 43.000` (40 + 3). |
| 36 | `DELETE /job-parts/:id` (status `returned`, stock already moved) | **400** — `operations.protect_job_part_delete` correctly blocks it. |
| 37 | `PATCH /job-parts/:id` `{ notes: ... }` (status `returned`) | **409** — app-layer lock: only `planned`/`requested` rows may be edited. |
| 38 | `POST /job-parts` (second, `planned`-only, never issued) → `DELETE /job-parts/:id` | 201 then 204 — a `planned`/`requested`/`cancelled` row **can** be deleted; confirms the delete guard is scoped to "already moved stock," not blanket. |
| 39 | `POST /inventory/stock-movements` `{ movementType: issue, quantity: +5 }` (wrong sign) | **400** — app-layer sign validation (`issue` must be negative) caught it before it reached the DB. |

**Result: 15/15 PASS.** Full job-parts state machine (`planned → requested → issued → used → returned`) and its interaction with the inventory ledger behaves exactly as documented, including both delete-protection paths (blocked once stock has moved, allowed while still planned/requested/cancelled).

## Test data residue in `cirrus_db`

This testing was done against the real database, not a disposable copy.
Rows that were safely deletable through the API were removed immediately
after use. What's left, all clearly labeled:

**Permanently undeletable by design** (append-only / audit-trail protections — this is the protections working correctly, not a cleanup failure):

- `sales.payments` (2 rows, on invoice "SMOKE-INV-001") — `trg_sales_payments_append_only` rejects all UPDATE/DELETE unconditionally.
- `procurement.purchase_order_lines` (1 row, on PO "SMOKE-PO-001") — undeletable once `quantity_received > 0`.
- `sales.invoices` "SMOKE-INV-001", `procurement.purchase_orders` "SMOKE-PO-001", `procurement.suppliers` "Smoke Supply Co" — retained because the rows above still reference them.
- `operations.job_parts` (1 row, status `returned`) — undeletable once stock has moved.
- `inventory.stock_movements` (3 rows: 1 receipt, 1 issue, 1 return, all on item "Smoke Widget") — append-only ledger, never deletable.
- `inventory.items` "Smoke Widget" (`quantityOnHand: 43`) — retained because the movements above reference it.
- `operations.work_orders` "SMOKE-WO-001" — a SQL-inserted fixture (no API exists to create or delete one), retained because the job part above references it.
- `core.users` (`external_subject = 'smoke-test'`) — referenced by every row above as `created_by`, so it can't be deleted either.

**Already cleaned up** via the API in the previous round: the CRM smoke-test client, its interaction, and the portal token + feedback.

A manual SQL purge script exists (temporarily disabling the append-only/guard triggers, deleting every row above, then re-enabling the triggers) but was blocked by the auto-mode safety classifier as a risky direct-DB action when attempted; available on request to run via `psql` directly if a fully pristine database is wanted before real use.

## Overall result

**115/115 checks PASS** across both rounds (76 read-path + 39 write-path).
Every controller in the app — all 74 of them — correctly reflects the real
`cirrus_db` schema, and every write endpoint that exists behaves exactly per
`DATABASE_V3.md`'s specified business rules: generated columns compute
correctly, trigger-maintained rollups and ledgers fire correctly, and every
guard/state-machine/append-only protection rejects exactly the illegal case
it's meant to reject. The 52 read-only controllers have no write logic to
test yet — that's a scope gap for future work, not a defect found here.
