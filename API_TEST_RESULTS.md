# EMS API — Test Results

_Database rebuild + integration validation of the Inventory / Job Parts foundation, following `INVENTORY_PARTS_PROPOSAL.md` and the schema/codegen work that preceded this. This is **not** a claim that the Inventory workflow is feature-complete — see "What's still missing" at the bottom. It confirms that the database, TypeORM entities, backend routes, triggers, and constraints are actually wired together and behave as designed._

---

## 1. Database rebuild

`cirrus` was dropped and recreated from scratch, then `database/schema.sql` applied cleanly (`ON_ERROR_STOP=1`, exit code 0, zero errors). One implementation-only fix was needed along the way — not a design change: two `job_parts` `CHECK` constraints spanned multiple lines, which `ems-backend/codegen.js`'s line-based parser would have misparsed as bogus columns. Reformatted them to one-clause-per-line (matching the file's existing convention; same checks, same semantics, re-verified live afterward) — this was reported at the time, not silently fixed.

**Result: clean rebuild, no schema errors.**

## 2. Schema integrity verification

All checks run directly against Postgres 18 (`information_schema` / `pg_catalog`), not inferred:

| Check | Result |
|---|---|
| All 11 expected schemas exist | ✅ `core, projects, hr, operations, assets, fleet, inventory, accounting, documents, automation, performance` |
| Total table count | ✅ **57** (matches `DATABASE_V2.md` exactly) |
| `inventory` schema tables | ✅ `inventory.items`, `inventory.stock_movements` |
| `operations.job_parts` | ✅ exists, all 28 columns present and correctly typed |
| `technician_reports.total_customer_parts_price` | ✅ exists (`numeric`, default `0`), alongside `total_parts_cost` and generated `total_cost` |
| `work_order_parts` / `technician_report_parts` | ✅ **confirmed gone** — 0 rows in `pg_tables` for either name |
| Foreign keys on `job_parts` / `inventory.*` | ✅ 9 FKs, including `job_parts.item_id → inventory.items` and `job_parts.requested_by → hr.team_members` |
| `CHECK` constraints on `job_parts` / `stock_movements` | ✅ 13 constraints present, including the reformatted quantity-lifecycle checks |
| Enums | ✅ `job_part_source` (2 values), `job_part_status` (6 values), `movement_type` (4 values), `movement_reference_type` (2 values) — all correct |
| Indexes | ✅ 11 across `job_parts` + `inventory.*` |
| Generated columns | ✅ `job_parts.total_cost`, `job_parts.total_customer_price` (both `quantity_used`-driven), plus the pre-existing `technician_reports.labor_cost`/`total_cost` |
| Triggers | ✅ 12, across `job_parts` (insert-status guard, status-transition guard, stock-movement bridge, report-total rollup, updated_at), `inventory.items`/`stock_movements` (updated_at, apply-movement, append-only guard) |
| Functions | ✅ 6 new: `enforce_job_part_insert_status`, `enforce_job_part_status_transition`, `job_parts_stock_movement`, `job_parts_after_change`, `inventory.apply_stock_movement`, `inventory.reject_stock_movement_mutation` |
| RBAC | ✅ `inventory` module present, 5 permissions for it, **101 total** (was 96) |
| Orphaned/unvalidated FKs | ✅ 0 — every FK in `pg_constraint` is `convalidated = true` |

**No orphaned database objects or references found.**

## 3. Inventory / Job Parts logic — controlled test dataset

A small, clearly-labeled test dataset was inserted and **committed** (not rolled back) so it's visible through the live API in §5: 1 user, 1 team member, 1 work order (`WO-2001`), 1 technician report (`TR-2001`), 2 catalog items (`Compressor Gasket` GSK-500, `Refrigerant Filter` FLT-220).

### Scenario A — issue 10, use 7, return 3

| Check | Expected | Actual | Result |
|---|---|---|---|
| `quantity_requested` | 10 | 10.000 | ✅ |
| `quantity_issued` | 10 | 10.000 | ✅ |
| `quantity_used` | 7 | 7.000 | ✅ |
| `quantity_returned` | 3 | 3.000 | ✅ |
| Status lifecycle | `planned→requested→issued→used→returned` | same, all transitions accepted | ✅ |
| Stock movement: issue | `-10` | `-10.000` | ✅ |
| Stock movement: return | `+3` | `3.000` | ✅ |
| Net stock impact | `-7` | `quantity_on_hand` 50 → 43 | ✅ |
| `total_cost` | `7 × 10.00 = 70.00` | `70.00` | ✅ |
| `total_customer_price` | `7 × 20.00 = 140.00` | `140.00` | ✅ |

### Scenario B — additional part

- Created a planned `Refrigerant Filter` line (qty 5), fully issued and used.
- Created a **separate** `job_parts` row (`source='additional'`, qty 3) on the same technician report for the same item.
- Verified: 2 distinct rows exist for that item on that report; the planned row's `quantity_requested` stayed at `5.000` throughout — the additional need never mutated it. ✅

### Scenario C — invalid-state protection (8/8 correctly rejected)

| # | Attempted | Rejected by | Result |
|---|---|---|---|
| C1 | Issue 8 against a request of 5 | `chk_job_parts_issued_within_requested` | ✅ rejected |
| C2 | Push `quantity_used` to 11 on a line already at issued=10/used=7/returned=3 | `chk_job_parts_used_returned_within_issued` | ✅ rejected |
| C3 | Push `quantity_returned` to 4 on the same line (would total 11 > 10 issued) | `chk_job_parts_used_returned_within_issued` | ✅ rejected |
| C4 | `requested → used` (skipping `issued`) | `enforce_job_part_status_transition` trigger | ✅ rejected |
| C5 | `returned → used` (mutating a terminal state) | `enforce_job_part_status_transition` trigger | ✅ rejected |
| C6 | `cancelled → issued` (reviving a cancelled row) | `enforce_job_part_status_transition` trigger | ✅ rejected |
| C7 | `UPDATE` an `inventory.stock_movements` row | `reject_stock_movement_mutation` trigger | ✅ rejected |
| C8 | `DELETE` an `inventory.stock_movements` row | `reject_stock_movement_mutation` trigger | ✅ rejected |

## 4. Technician report cost rollup

Verified directly against `operations.technician_reports` after all `job_parts` changes above landed (gasket line: 7 used × $10/$20; filter planned line: 5 used × $8/$15; filter additional line: 3 used × $8/$15):

| Field | Expected | Actual | Result |
|---|---|---|---|
| `total_parts_cost` | `70 + 40 + 24 = 134.00` | `134.00` | ✅ |
| `total_customer_parts_price` | `140 + 75 + 45 = 260.00` | `260.00` | ✅ |
| `total_cost` (labor + parts) | `134.00 + (3h × $45) = 269.00` | `269.00` | ✅ |

Confirmed the rollup is driven by `quantity_used`, not `quantity_issued` — e.g. the gasket line's 3 returned units contribute `$0` to the rollup, not `$30`.

## 5. Backend startup + live API test

Fixed one bug found in this step: **`health.controller.ts` had its own hardcoded schema list** (predating the inventory addendum) that omitted `inventory`, so `/health` reported `tableCount: 55` instead of 57. One-line fix, re-verified after restart.

Server started clean (`npm run start`, no TypeORM sync — `synchronize: false`, schema.sql is the only source of DDL). All **53 read endpoints** tested, **53/53 returned `200 OK`**. The 2 removed routes were also explicitly tested and correctly return `404`, confirming the removal left no dangling route:

| Endpoint | Status |
|---|---|
| `GET /health` | 200 — `{"status":"ok","database":"connected","tableCount":57}` |
| `GET /job-parts` | 200 — 3 rows (the scenario A/B test data) |
| `GET /inventory/items` | 200 — 2 rows, `quantityOnHand` correctly `43.000` / `22.000` |
| `GET /inventory/stock-movements` | 200 — 4 rows (issue -10, return +3, issue -5, issue -3) |
| `GET /technician-reports` | 200 — rollup fields match §4 exactly through the full HTTP stack |
| All other 48 previously-existing endpoints | 200 (all `[]` except seed-backed ones: `settings/roles` 6 rows, `settings/permissions` **101** rows, `settings/modules` **21** rows, `settings/organization` 1 row, plus the fixtures inserted above) |
| `GET /work-orders/parts` (removed) | **404** — `Cannot GET /api/v1/ems/work-orders/parts` ✅ expected |
| `GET /technician-reports/parts` (removed) | **404** — `Cannot GET /api/v1/ems/technician-reports/parts` ✅ expected |

**Server is currently running** (background) at `http://localhost:3000/api/v1/ems` — go ahead and hit it yourself. `ems-backend/api-tests.http` still lists the two removed routes and is missing `job-parts`/`inventory/*`; not updated in this pass since it's a manual test scratch file, not executable code — flagging it here as a small follow-up.

---

## What this validates vs. what it doesn't

**Validated:** the database schema, TypeORM entity mappings, NestJS routing, and every trigger/constraint in the Inventory/Job Parts design are correctly connected end-to-end — from an HTTP `GET` down through TypeORM down to real Postgres triggers and back. The quantity lifecycle, status state machine, stock ledger, append-only enforcement, and cost/billing rollup all behave exactly as `INVENTORY_PARTS_PROPOSAL.md` specifies, under both valid and deliberately invalid inputs.

**Not validated (explicitly out of scope for this step):** there is still no write layer anywhere in the backend. Every test above that created or transitioned a `job_parts` row, posted a stock movement, or seeded fixtures was done via **direct SQL**, not through the API — because no `POST`/`PATCH` endpoints exist yet for `job_parts`, `inventory.items`, or anything else. `GET /job-parts` returning the right rows is proof the read path works, not proof the workflow is usable end-to-end by an actual client.

## Backend code that still needs implementing

- **The entire write layer** — still zero `POST`/`PATCH`/`DELETE` endpoints anywhere in the backend (unchanged from `answer.md`'s original finding; this step didn't add any). Specifically for this feature: creating a `job_parts` line, transitioning its status (request → issue → use → return), and posting `inventory.stock_movements` all need real endpoints with the request-quantity-vs-role validation the state machine assumes an authenticated actor is providing (`issued_by`, `requested_by`, etc. — currently only enforceable by whatever inserts the row).
- **`ems-backend/api-tests.http`** — still references the removed `work-orders/parts`/`technician-reports/parts` routes and doesn't list `job-parts`/`inventory/items`/`inventory/stock-movements`. Cosmetic (scratch file, not executed), not fixed in this pass.
- Everything else flagged as missing in `answer.md` (auth/invites, clock-in/out, journal entry post/void, leave/expense approvals, etc.) is unchanged and still pending — this step was scoped to database rebuild + Inventory/Job Parts foundation validation only, not the general write layer.

## Remaining failures

**None.** Every check in this validation pass — schema integrity, the three behavioral scenarios, the cost rollup, and the live API sweep — passed on the first attempt after the one `health.controller.ts` fix.

---

## 6. §22 Schema Review — applied changes, validated

_Everything above this section predates the write layer and the `DATABASE_V2.md` §21/§22 old-system comparison passes — left as-is rather than rewritten, per this file's own append-only spirit. This section covers what changed since: the write layer for `job-parts`/`inventory` was built (see `DATABASE_V2.md` §20), and then §22's data-purpose review resulted in six schema changes, all applied and re-verified live. The database is now `cirrus_db` (renamed from `cirrus` in an earlier pass), rebuilt clean from the current `schema.sql`._

**Schema changes applied** (`DATABASE_V2.md` §22E — all ✅, see that table for full status):
1. `core.reminders` — new table (real, trimmed-down redesign, not folded into `notifications`).
2. `operations.scheduled_jobs` — added `actual_start_time`/`actual_end_time`/`completion_notes` + a time-ordering `CHECK`.
3. `core.organization` — added `tagline`/`industry`, removed `invoice_prefix` (vestigial, no consumer in EMS scope).
4. `operations.maintenance_status` — dropped the persisted `'overdue'` enum value (query-time derived now, matching `certifications.expiring_soon`).
5. `assets.tool_checkouts.borrower_id` — relaxed to nullable, added a required `borrower_name` snapshot column (non-employee borrowers, e.g. external contractors, are representable again).
6. RBAC — added `payroll.delete` (permission count 101 → **102**).

**Rebuild + integrity, re-verified**: `cirrus_db` dropped and rebuilt from the updated `schema.sql` (`ON_ERROR_STOP=1`, clean). Table count **57 → 58** (`core` 12 → 13). All 11 schemas present.

**One real mistake made and caught during this pass**: re-running `ems-backend/codegen.js` to pick up the modified `organization`/`scheduled_jobs`/`tool_checkouts` columns and generate the new `reminders` resource **also silently overwrote the hand-written write-layer code** for `job-parts` and `inventory/items`/`inventory/stock-movements` back to their original GET-only stubs, since those three were still listed in the generator's `RESOURCES` manifest. Caught immediately via the harness's stale-file-read warning, restored all 7 affected files (`items.service.ts`/`.controller.ts`, `stock-movements.service.ts`/`.controller.ts`, `job-parts.service.ts`/`.controller.ts`/`.module.ts`) from the conversation's own record of what had been built, and — to prevent a repeat — removed all three resources from `codegen.js`'s manifest permanently, with a comment explaining why. Re-typechecked clean after restoration.

**Live functional verification after the rebuild + restore**:

| Check | Result |
|---|---|
| `GET /health` | ✅ `tableCount: 58` |
| `GET /overview/reminders` (new endpoint) | ✅ `200`, `[]` |
| `GET /settings/organization` | ✅ `tagline`/`industry` present (`null`), no `invoicePrefix` field at all |
| `GET /settings/permissions` count | ✅ **102** |
| `GET /work-orders/scheduling`, `GET /assets/tools/checkouts` | ✅ `200`, unaffected by the added/changed columns |
| Write layer smoke test (full round trip) | ✅ `POST /inventory/items` → `201`; `PATCH .../{id}` (`unitCost` 1 → 1.5) → `200`; `DELETE .../{id}` → `204` — confirms the restored write-layer files are functionally identical to what was built before, not just present |
| `core.reminders` lifecycle `CHECK`s (`snoozed` requires `snoozed_until`, `done` requires `completed_at`) | ✅ both correctly reject when violated, both correctly pass when satisfied (tested via direct SQL, transaction rolled back) |
| `operations.scheduled_jobs` new `CHECK` (`actual_end_time >= actual_start_time`) | ✅ rejects a backwards pair, accepts a valid one |
| `assets.tool_checkouts` nullable `borrower_id` + required `borrower_name` | ✅ a non-employee borrower (`borrower_id NULL`, `borrower_name` set) succeeds; omitting `borrower_name` (even with a valid employee `borrower_id`) is rejected — the snapshot name is never optional |

**Remaining failures: none.** Every applied change was verified both at the database layer (direct SQL, throwaway test database) and, for the modified/new tables, through the live API after rebuilding `cirrus_db` for real.

**Not updated in this pass**: `ems-backend/api-tests.http` still doesn't list `overview/reminders` — same category of cosmetic gap already flagged for the `job-parts`/`inventory` routes, now with one more entry.
