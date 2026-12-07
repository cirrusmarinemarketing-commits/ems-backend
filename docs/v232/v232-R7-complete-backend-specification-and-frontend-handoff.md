# v232-R7 — Complete Backend Specification & Frontend Handoff

## Document metadata

| Field | Value |
|---|---|
| Version | v232 |
| Subversion | R7 |
| Document type | Backend Specification & Frontend Handoff |
| Date | 2026-12-05 |
| Status | **READY WITH DOCUMENTED LIMITATIONS** |
| Supersedes | No previous implementation or verification report. This document consolidates them for frontend integration. The original reports remain the historical record and were not modified to produce this one. |

**CLAUDE.md conflict note:** no clock-time timestamp is included in this metadata table, consistent with CLAUDE.md's standing "no timestamps" rule (which states it overrides any conflicting instruction) and the same resolution applied to every other v232 report this session.

**Evidence labels used throughout this document:**
- **LIVE-VERIFIED** — confirmed by an actual HTTP request against the running API and/or a direct, independent database query, in a specific cited round.
- **SCHEMA-VERIFIED** — the database column/table/constraint/type was confirmed to exist with the stated shape via a direct, read-only database query (not merely by reading migration source).
- **SOURCE-VERIFIED** — confirmed only by reading the current backend source code; never independently executed this session.
- **NOT TESTED** — neither executed nor independently confirmed by any means.

---

## 1. Overview and Scope

v232 added document fields, return-condition handling, a damaged-item quarantine lifecycle, and an automatic stock-credit-withholding remark to the EMS inventory backend (`ems-backend`), across seven rounds (Phase 1, Phase 1 re-verification + Phase 2, R1–R6). This document consolidates all of them into one self-contained reference for the Stock System frontend team — **reading this document is sufficient; the seven historical reports it draws from do not need to be read separately.**

**In scope of v232, and covered here:** 10 new document fields across Requisitions/Returns/Sales; return-line `condition` (`good`/`damaged`/`lost`) and `remark`; the `inventory.damaged_items` quarantine lifecycle and its status-history audit trail; the automatic withholding-remark feature; the `damaged_items.manage` permission and its role grants.

**Explicitly out of scope, unchanged by v232:** the Stock System frontend itself (no frontend file was ever modified by any v232 round); who may approve a requisition/return/sale (pre-existing, permission-free, by design); `inventory.items.is_active`'s creation (pre-existing from an earlier round — v232 only added its first-ever *enforcement*).

---

## 2. Document Fields

All 10 fields added by `1796186000000-InventoryDocumentFieldsV232.ts`. All are nullable `text` columns (except `actualReturnDate`, `date`), optional on every DTO, and persisted as `?? null` when omitted — every existing caller's behavior is unchanged if it never sends them.

| Table | Field (camelCase / column) | Type | Validation | DB mapping | Verification |
|---|---|---|---|---|---|
| Requisitions | `borrowerName` / `borrower_name` | `text`, nullable | `@IsOptional() @IsString()` | `inventory.requisitions.borrower_name` | **SCHEMA-VERIFIED** (R3) |
| Requisitions | `note` / `note` | `text`, nullable | `@IsOptional() @IsString()` | `inventory.requisitions.note` | **SCHEMA-VERIFIED** (R3) |
| Returns | `returnerName` / `returner_name` | `text`, nullable | `@IsOptional() @IsString()` | `inventory.returns.returner_name` | **SCHEMA-VERIFIED** (R3) |
| Returns | `actualReturnDate` / `actual_return_date` | `date`, nullable | `@IsOptional() @IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/)` — **both** validators are required; `@IsDateString()` alone also accepts a full ISO 8601 date-**time** string, confirmed by direct test during Phase 1 | `inventory.returns.actual_return_date` | **SCHEMA-VERIFIED** (R3) |
| Returns | `note` / `note` | `text`, nullable | `@IsOptional() @IsString()` | `inventory.returns.note` | **LIVE-VERIFIED** (R4 — populated and returned correctly in 3 real API round-trips) |
| Sales | `customerPhone` / `customer_phone` | `text`, nullable | `@IsOptional() @IsString()` | `inventory.sales.customer_phone` | **SCHEMA-VERIFIED** (R3) |
| Sales | `customerTaxId` / `customer_tax_id` | `text`, nullable | `@IsOptional() @IsString()` | `inventory.sales.customer_tax_id` | **SCHEMA-VERIFIED** (R3) |
| Sales | `customerAddress` / `customer_address` | `text`, nullable | `@IsOptional() @IsString()` | `inventory.sales.customer_address` | **SCHEMA-VERIFIED** (R3) |
| Sales | `paymentMethod` / `payment_method` | `text`, nullable | `@IsOptional() @IsString()` — **plain string, not a validated enum**, even though the frontend's own type is `'cash' \| 'transfer' \| 'credit'`; the backend accepts any string | `inventory.sales.payment_method` | **SCHEMA-VERIFIED** (R3) |
| Sales | `note` / `note` | `text`, nullable | `@IsOptional() @IsString()` | `inventory.sales.note` | **SCHEMA-VERIFIED** (R3) — independent from `vesselName` by construction (separate column, separate DTO field, never cross-read) |

**Only 1 of these 10 fields (`returns.note`) has completed a live API round-trip.** The other 9 are schema-verified (the column exists, with the correct type and nullability, confirmed directly against Live DB in R3) but have never been populated through an actual `POST` this session. **Frontend implication:** there is no reason to expect any of the 9 to behave differently from `returns.note` (identical DTO/entity/service pattern for all 10), but none has been directly observed round-tripping.

---

## 3. Return Policies — Good, Damaged, Lost

`inventory.return_lines.condition` (enum `good`/`damaged`/`lost`, default `good`) controls what happens when a return is approved, evaluated inside `inventory.returns_on_status_change()` (the trigger fired by `POST /inventory/returns/:id/approve`):

| Condition | Stock ledger effect | Damaged-item record | Verification |
|---|---|---|---|
| `good`, part active | One `stock_ledger` credit row posted (`movement_type='return'`) | None | **LIVE-VERIFIED** (R4: +1 ledger row, +1 available stock, independently confirmed by direct query) |
| `good`, part **inactive** | **No credit posted** | None (the return line itself is still approved and still recorded as `'good'`) | **SOURCE-VERIFIED** for the credit-withholding logic itself (trigger body read directly, R2/R3); **SCHEMA-VERIFIED** that the live trigger body matches source exactly (R3); **never executed against a real approval** — see §12 |
| `damaged` (remark required) | No credit | One `inventory.damaged_items` row (status `damaged`) + one `damaged_item_status_history` row (`NULL → damaged`) | **LIVE-VERIFIED** (R4: confirmed via direct query — exactly one row each, correct remark, correct actor) |
| `lost` | No credit | None | **LIVE-VERIFIED** (R4: confirmed zero side effects via direct query) |

**Validation (two independent layers):**
1. **DTO** (`CreateReturnLineDto`): `condition` optional, `@IsIn(['good','damaged','lost'])`; `remark` required and non-blank **only when** `condition === 'damaged'` (`@ValidateIf` + `@IsNotEmpty()` + `@Matches(/\S/)`).
2. **Database** (`return_lines_damaged_requires_remark` CHECK constraint): the identical rule, as a backstop.

Both layers confirmed **LIVE-VERIFIED** in R4: a `damaged` return without a remark was rejected with `400` before the DTO layer even reached the database; an unsupported condition value (`"broken"`) was rejected the same way. The CHECK constraint's *independent* enforcement (bypassing the DTO) has not itself been separately exercised — **SOURCE-VERIFIED** only for that specific layer in isolation.

The pre-existing return-policy (`full`/`partial`/`none`, on `inventory.items.return_policy`) and cumulative-already-returned-quantity validation apply uniformly to all three conditions, unchanged by v232 — a `lost` or `damaged` line still counts toward "how much of this requisition line has been returned."

---

## 4. Master Item Inactive Policy and Automatic Withholding Remark

`inventory.items.is_active` (boolean, pre-existing, default `true`) is enforced in three places, all added or extended by v232:

1. **Issue time** (`requisitions.service.ts`, `sales.service.ts`): a requisition or sale line against an inactive part is rejected with `400`, `errorCode: 'PART_INACTIVE'`. **LIVE-VERIFIED** (R4: confirmed against the one real inactive test item, zero rows created on rejection).
2. **Return-approval time, `good` branch** (the trigger, §3): the credit is withheld for a `good` return against an inactive part. **SOURCE-VERIFIED only** — this specific branch has never fired against a real approval (see §12).
3. **`markGood()`** (`DamagedItemsService`): rejects with `400`, `errorCode: 'DAMAGED_ITEM_PART_INACTIVE'`, if the part is inactive when an authorized user tries to restore a damaged quantity. **SOURCE-VERIFIED only** (unit-tested against a fake repository, never executed live).

### Automatic withholding remark

When the trigger withholds a credit (case 2 above), it appends a fixed-format explanation to that return line's own `remark` column — **not a new field**:

```
[AUTO-WITHHELD] Stock credit withheld at approval: part <uuid> is deactivated (is_active = false). No stock_ledger credit was posted for this return line.
```

- `[AUTO-WITHHELD]` is a stable, never-translated marker, also used as the duplicate-prevention anchor.
- A pre-existing user remark is preserved and the message is appended after a blank line; an empty/`NULL` remark becomes just the message.
- Duplicate prevention: the trigger checks for the marker's presence before writing, skipping the update if already present.
- **A correction to earlier internal reasoning, resolved in R2**: an earlier round's reasoning claimed the `uuid`-to-`text` concatenation in this message would fail to resolve without an explicit `::text` cast. This was tested directly (pure, zero-side-effect `SELECT` expressions against Live DB, R2) and found **incorrect** — Postgres resolves this concatenation without a cast via a dedicated `anynonarray`/`text` operator overload. The explicit cast present in the code is harmless, not required. **LIVE-VERIFIED** (R2, as a pure expression; the full message-construction expression was also confirmed to produce exactly the format above).
- **Frontend implication**: a `good`-condition return against a now-deactivated part returns a normal `200 approved` response with no distinct error field — the only signal is this text inside `remark`. A return/return-line display screen should render `remark` prominently, not treat it as optional metadata.

**The complete end-to-end business scenario — create a pending `good` return while the part is active, deactivate the part, approve, observe the withheld credit and appended remark, restore the part — has never been executed against a real record, in any round, in this feature's history.** This is the single largest unresolved gap in this specification; see §12/§13.

---

## 5. Damaged Item Data Model

### `inventory.damaged_items`

| Column / field | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `returnLineId` / `return_line_id` | `uuid`, `UNIQUE`, FK → `return_lines(id)` `ON DELETE RESTRICT` | One damaged-item row per return line, never more than one |
| `partId` / `part_id` | `uuid`, FK → `items(id)` `ON DELETE RESTRICT` | |
| `lotId` / `lot_id` | `uuid`, FK → `lots(id)` `ON DELETE RESTRICT` | |
| `quantity` | `numeric(12,3)`, `CHECK (quantity > 0)` | |
| `remark` | `text`, `NOT NULL` | Copied from the return line's own remark at creation; never blank (the return line itself required one to reach `damaged`) |
| `status` | enum `damaged_item_status` (`damaged`\|`good`\|`deactivated`), default `damaged` | |
| `createdAt` / `created_at` | `timestamptz`, default `now()` | |
| `createdBy` / `created_by` | `uuid`, FK → `core.users(id)` | The return's `reviewedBy` (the approver), not the returner |
| `createdByName` | not persisted — resolved on read via `attachUserNames()` | |

**Created only by the database trigger**, at return-approval time. `DamagedItemsService` has no `create()` method — only `markGood()` (`damaged → good`) and `deactivate()` (`damaged → deactivated`), both requiring the row to currently be `damaged`. There is no `good → deactivated` path and no transition out of `deactivated` (permanent, by construction).

### `inventory.damaged_item_status_history`

| Column / field | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `damagedItemId` / `damaged_item_id` | `uuid`, FK → `damaged_items(id)` `ON DELETE CASCADE` | |
| `fromStatus` / `from_status` | enum, nullable | `NULL` for the initial creation event |
| `toStatus` / `to_status` | enum, `NOT NULL` | |
| `changedBy` / `changed_by` | `uuid`, FK → `core.users(id)` | |
| `changedAt` / `changed_at` | `timestamptz` | **Discrepancy resolved in this document**: the Phase 2 report flagged this column as relying on TypeORM's default-via-property-omission behavior with an explicit, plain `@Column` (not `@CreateDateColumn`), and listed it as NOT TESTED. **This has since been live-verified**: R4's real, authenticated `damaged`-condition return approval produced a `damaged_item_status_history` row with a correctly server-populated, non-null `changed_at` timestamp, confirmed by direct database query. Reclassified here from NOT TESTED to **LIVE-VERIFIED**. |

Every status transition — including the initial `damaged` creation — is recorded here with actor and timestamp. **LIVE-VERIFIED** for the creation event (R4); **NOT TESTED** for a `markGood`/`deactivate` transition event (§12).

---

## 6. Stock and Transaction Rules

- **`inventory.stock_ledger` is append-only**, enforced by `trg_stock_ledger_append_only` (rejects any `UPDATE`/`DELETE`). **LIVE-VERIFIED** present and enabled (R3).
- **Available stock** = ledger balance minus active reservations (`inventory.part_balances_available`), not a stored column. **LIVE-VERIFIED** — observed changing by exactly the expected amount after the R4 `good`-condition test (+1).
- **A quantity is issuable only if it was ever credited to the ledger.** `damaged`/`lost` return quantities, and a `good` return against an inactive part, are never credited — so they are structurally unissuable, with no separate runtime check needed in the issue path for those specific cases.
- **Duplicate-credit prevention, at two layers, tested to different depths:**
  - **Return approval (service layer)**: `approveReturn()` rejects re-approving an already-approved return (`400`, "Only a pending return can be approved"). **LIVE-VERIFIED** (R4) — but this is the *service-layer* guard; it fires before any `UPDATE` reaches the database, so this test did not exercise the trigger's own guard.
  - **Return approval (trigger layer)**: `trg_returns_on_status_change`'s own `WHEN (NEW.status IS DISTINCT FROM OLD.status)` clause is the only remaining protection if the service-layer guard were ever bypassed. **SOURCE-VERIFIED / SCHEMA-VERIFIED** (confirmed live and unchanged, R3) but never actually required to fire twice in practice.
  - **`markGood()`/`deactivate()`**: a pessimistic row lock plus a `status !== 'damaged'` guard inside one transaction, intended to prevent two concurrent calls from both crediting the same row. **SOURCE-VERIFIED only** — unit-tested against fakes (R1), never executed against a real row, and the "attempt the same transition again" check from R6's own task list was never run (§12).
- **A return itself is never blocked by any of the above** — a returner can always document returning a physical item, regardless of its condition or the part's active status; only the *crediting* of that quantity is ever withheld.

---

## 7. Permissions and Authorization

| Permission code | Domain | Action | Used by |
|---|---|---|---|
| `requisitions.create` | field | create | `POST /inventory/requisitions`, `/returns`, `/sales` |
| `requisitions.read` | field | read | `GET` on requisitions/returns/sales/damaged-items |
| `damaged_items.manage` | field | update (closest enum fit; `action` has no runtime authorization effect) | `PATCH .../mark-good`, `PATCH .../deactivate` |

**`damaged_items.manage` exists exactly once** in `core.permissions`. **LIVE-VERIFIED** granted to exactly these six roles, and no others (R5, independently re-confirmed by a second, separate database connection): **Accountant, Admin, Manager, Owner, Stock/Store, Technician.** Granted via the repository's real `RoleService.replacePermissions()` mechanism (not a migration). The guarantee that no role's pre-existing permissions were dropped is **structural, not statistical**: each role's desired permission set was built as `before ∪ {damaged_items.manage}` — never a subset of `before` — so that method's own internal `toRemove` computation was provably empty by construction for all six roles. Per-role count deltas of exactly `+1` and a direct spot-check that all six still hold `requisitions.read` afterward are corroborating evidence, not the primary proof (count-matching alone cannot rule out one permission dropped and two added at the same net delta).

**Authorization behavior, LIVE-VERIFIED (R4/R5):**
- No/invalid JWT → `401`.
- Valid JWT, missing permission → `403`, `{"error":"Forbidden","errorCode":"PERMISSION_DENIED"}`.
- Valid JWT, permission present, target not found → `404`, plain `{"message":"... not found"}` (**no** `errorCode` on this one — a frontend cannot distinguish "not found" from other unstructured 404s by `errorCode` alone).
- The 403→404 transition for the **same account, same request**, before and after the R5 grant, was directly observed — concrete proof the grant took live effect.

**`approve`/`reject` on all three document types (requisitions/returns/sales) require only a valid login — no permission check of any kind.** This is a deliberate, pre-existing design decision from well before v232, re-confirmed unchanged this session. Any authenticated user can approve any pending requisition/return/sale.

---

## 8. Complete API Reference

All routes below carry the global prefix `/api/v1/ems` (e.g. `POST /api/v1/ems/inventory/returns`), omitted below for brevity, exactly as confirmed live against `http://localhost:3000` throughout R3–R6.

### Requisitions (`/inventory/requisitions`)
| Method | Route | Permission | Request | Response / side effects | Verification |
|---|---|---|---|---|---|
| POST | `/` | `requisitions.create` | `{lines:[{partId, quantity}], evidenceImagePath?, expectedReturnDate?, borrowerName?, note?}` | Creates `pending` requisition; rejects with `400 PART_INACTIVE` if any line's part is inactive | **LIVE-VERIFIED** for the `PART_INACTIVE` rejection (R4); schema for optional fields SCHEMA-VERIFIED |
| GET | `/`, `/:id` | `requisitions.read` | — | List / single + lines | **LIVE-VERIFIED** (list, R4); detail SOURCE-VERIFIED |
| PATCH | `/:id` | `requisitions.create` + caller must be the original requester | `{expectedReturnDate?}` — **only** updatable field | Updates requisition | SOURCE-VERIFIED |
| POST | `/:id/approve`, `/:id/reject` | JWT only | — | Status change; approve posts FIFO reservation | SOURCE-VERIFIED |

### Returns (`/inventory/returns`)
| Method | Route | Permission | Request | Response / side effects | Verification |
|---|---|---|---|---|---|
| POST | `/` | `requisitions.create` | `{lines:[{requisitionLineId, quantity, condition?, remark?}], evidenceImagePath?, returnerName?, actualReturnDate?, note?}` | Creates `pending` return | **LIVE-VERIFIED** (R4, all 3 conditions + 2 rejection cases) |
| GET | `/`, `/:id` | `requisitions.read` | — | List / single + lines | **LIVE-VERIFIED** (R4) |
| POST | `/:id/approve` | JWT only | — | Fires `returns_on_status_change()` — see §3 | **LIVE-VERIFIED** (R4, good/damaged/lost all independently confirmed) |
| POST | `/:id/reject` | JWT only | — | Status → `rejected` | SOURCE-VERIFIED |

### Sales (`/inventory/sales`)
| Method | Route | Permission | Request | Response / side effects | Verification |
|---|---|---|---|---|---|
| POST | `/` | `requisitions.create` | `{customerName!, lines:[{partId, quantity, soldPrice?}], vesselName?, evidenceImagePath?, customerPhone?, customerTaxId?, customerAddress?, paymentMethod?, note?}` | Creates `pending` sale | SCHEMA-VERIFIED (fields); no live `POST` was made this session |
| GET | `/`, `/:id` | `requisitions.read` | — | List / single + lines | SOURCE-VERIFIED |
| POST | `/:id/approve`, `/:id/reject` | JWT only | — | Status change | SOURCE-VERIFIED |

### Damaged Items (`/inventory/damaged-items`)
| Method | Route | Permission | Request | Response | Verification |
|---|---|---|---|---|---|
| GET | `/` | `requisitions.read` | — | `DamagedItem[]` (see §5) | **LIVE-VERIFIED** (R4) |
| GET | `/:id` | `requisitions.read` | — | `DamagedItem & {history: DamagedItemStatusHistory[]}` | **SOURCE-VERIFIED only** — never independently exercised via a live authenticated call (flagged as a gap in R4, still open — §12) |
| PATCH | `/:id/mark-good` | `damaged_items.manage` | no body | Updated `DamagedItem` (`status: 'good'`); posts one `stock_ledger` credit + one history row (**source-inspection only — never executed live**) | **NOT TESTED** (§12) |
| PATCH | `/:id/deactivate` | `damaged_items.manage` | no body | Updated `DamagedItem` (`status: 'deactivated'`); no credit, ever | **NOT TESTED** (§12) |

### Common error shapes, all LIVE-VERIFIED
```
400 validation:   {"message": ["..."], "error": "Bad Request", "statusCode": 400, "errorCode": "VALIDATION_FAILED"}
400 business rule: {"message": "...", "error": "Bad Request", "statusCode": 400, "errorCode": "PART_INACTIVE" | "DAMAGED_ITEM_NOT_DAMAGED" | "DAMAGED_ITEM_PART_INACTIVE"}
401:               {"statusCode": 401, "message": "Unauthorized"}
403:               {"message": "Missing permission: <code>", "error": "Forbidden", "statusCode": 403, "errorCode": "PERMISSION_DENIED"}
404:               {"message": "... not found"}   (no errorCode)
```
`DAMAGED_ITEM_NOT_DAMAGED`/`DAMAGED_ITEM_PART_INACTIVE` specifically: **SOURCE-VERIFIED only** (never triggered by a live call this session, since `mark-good`/`deactivate` were never exercised against a real row — §12).

---

## 9. Frontend Integration Guidance

- **Always render `remark` on a return-line display**, not just for the `damaged` condition's own remark — it is also the only channel for the automatic withholding explanation (§4). Treat its absence as meaningful (no credit was withheld) rather than merely "no note."
- **Do not rely on `errorCode` to distinguish "not found" from other 404s** — only validation/business-rule/permission errors carry one (§8).
- **Any logged-in user can approve/reject a requisition, return, or sale** — there is no permission-based gate to reflect in an "approval" UI beyond "is the user logged in."
- **`paymentMethod` is an unvalidated free-text field on the backend** — any client-side constraint (e.g. a fixed `cash`/`transfer`/`credit` set) is enforced only by the frontend, not the API.
- **A `good`-condition return against an already-inactive part cannot currently be produced through the normal workflow against existing test data** (confirmed in R4) — once a part is deactivated, it can no longer be newly requisitioned (`PART_INACTIVE`), so this scenario can only arise from a part deactivated *after* issuance but *before* return approval. This is a backend/timing fact, not a frontend concern, but explains why no live example of the automatic-withholding remark currently exists in the system to point to.
- **Treat `mark-good` and `deactivate` as provisional** (§12/§13) — build the UI against the documented contract (§8), but expect a backend verification pass before relying on their success-path behavior in production.

---

## 10. Database Migration and Deployment Record

All four v232 migrations are **applied to production `cirrus_db`**, confirmed live (R3), in this order:

| # | Migration | Applied | Verified post-migration |
|---|---|---|---|
| 1 | `1796186000000-InventoryDocumentFieldsV232` | ✅ (R3) | All 10 columns confirmed present with correct types (R3) |
| 2 | `1796187000000-ReturnConditionAndDamagedItems` | ✅ (R3) | `condition`/`remark` columns, both new tables, all constraints/indexes/FKs, enum values — all confirmed present and matching source exactly (R3) |
| 3 | `1796188000000-DamagedItemsPermission` | ✅ (R3) | Permission row confirmed present, zero role grants at that point (R3) |
| 4 | `1796189000000-AutomaticWithholdingRemark` | ✅ (R3) | Live trigger function body confirmed **textually identical** to migration source via `pg_get_functiondef()` (R3) |

Executed via the repository's own `npm run migration:run` (TypeORM CLI), after explicit, real-time user authorization overriding the standing "never write to live cirrus_db" rule for this specific action (R3). Zero errors; zero unintended data writes (confirmed: `stock_ledger` row count unchanged by the migration run itself, R3).

**Permission grant** (`damaged_items.manage` → 6 roles) applied via `RoleService.replacePermissions()`, confirmed live (R5), **not** a migration.

---

## 11. Verification History — R1 through R6

| Round | Focus | Key outcome |
|---|---|---|
| Phase 1 | 10 document fields | Implemented, unit-tested, migration created but not executed |
| Phase 1-verify + Phase 2 | Re-verified Phase 1 (clean); implemented condition/remark, damaged-item lifecycle, trigger replacement, `is_active` enforcement | 23 new tests, 117/117 full regression, zero new TS errors |
| R1 | Automatic withholding remark + final backend review | New migration layered on top (not an edit); found and fixed a stray-backtick compile defect and reasoned through a `uuid::text` cast (later found unnecessary, R2) |
| R2 | Live DB pre-migration review (read-only) | Confirmed zero schema drift; **the `uuid::text` cast reasoning from R1 was empirically tested and found incorrect** — corrected, no code change needed |
| R3 | Live DB migration execution | All 4 migrations applied successfully; full structural post-migration verification; zero errors, zero unintended writes |
| R4 | Live DB permission & API functional verification | First real functional tests: good/damaged/lost conditions, duplicate-approval rejection, validation rejections, unauthenticated/unauthorized checks — all independently DB-confirmed, not just trusted from API responses |
| R5 | Live DB permission grant | Granted `damaged_items.manage` to the 6 recommended roles, independently verified from a second connection |
| R6 | Final workflow verification attempt | **Blocked by design** — no authenticated session available and the round's own rules forbade obtaining one by requesting credentials; produced the frontend contract draft this document supersedes with a consolidated, corrected version |

**A genuine correction surfaced and tracked across rounds**: R1's `uuid::text` cast reasoning was wrong; R2 caught this empirically and corrected it in both the R1 report (via a prepended correction block, per this project's "never edit, only prepend a correction" rule) and the shared progress log. This document states the corrected fact directly (§4) rather than repeating the original error.

---

## 12. Known Limitations and Outstanding Verification

Preserved explicitly from R6, **unresolved as of this document**:

1. **Damaged → Good has never been executed against a real record**, anywhere, in this feature's history.
2. **Damaged → Deactivated has never been executed against a real record**, anywhere, in this feature's history.
3. **The automatic withholding remark's full business scenario has never been executed against a real record** — only its underlying SQL expressions (R2) and the live trigger body's text (R3) have been independently confirmed.
4. **Authenticated Damaged Item detail/history GET (`GET /inventory/damaged-items/:id`) has not been separately exercised through the API** — only the list endpoint was (R4).
5. **9 of the 10 Phase-1 document fields have not completed a live API round-trip** — only `returns.note` has (§2).

**One item resolved since R6, tracked transparently**: `DamagedItemStatusHistory.changedAt`'s reliance on TypeORM's default-via-omission behavior, flagged NOT TESTED since Phase 2, is now **LIVE-VERIFIED** — R4's real creation event produced a correctly populated, non-null timestamp (§5).

**Additional, lower-priority gaps**, not blocking: the trigger-layer duplicate-credit guard (vs. the service-layer one, which is verified) has never been required to fire; `markGood()`/`deactivate()`'s row-lock concurrency behavior is unit-tested against fakes only; a pre-existing `reviewed_by`-attribution race under near-simultaneous concurrent approvals (unrelated to v232, flagged since R1) remains reasoned-through, not reproduced.

---

## 13. Final Backend-to-Frontend Handoff Status

**READY WITH DOCUMENTED LIMITATIONS.**

Document-field persistence (schema-level, all 10; live round-trip, 1 of 10), return-condition handling (all 3 values, live), stock-ledger crediting (live), damaged-item quarantine creation (live), and the full permission model (live) are independently verified against real database state and the running application. A frontend team can build against §8's contract for these flows now.

**This conclusion carries forward an explicit judgment call, not a fact the evidence uniquely determines** (stated plainly, per R6's own practice): items 1–3 in §12 — the two damaged-item lifecycle transitions and the automatic-withholding-remark scenario — sit at the functional center of this feature, not its periphery, and have never been executed against a real record by any round. The judgment made here is that a backend defect in those specific code paths would require only a backend fix, not frontend rework, so frontend development on the damaged-item management screen and any UI surfacing the automatic remark may proceed against the documented contract **as provisional**, pending a future round with an authenticated test session to close items 1–4 in §12. A reader with a different risk tolerance could reasonably prefer withholding sign-off on those two UI surfaces specifically until that verification exists — this document does not overrule that judgment, only states its own.

---

## 14. Frontend Integration Checklist

- [ ] Add `borrowerName`/`note` inputs to the Requisition creation form (schema-verified field, not yet live-round-tripped — §2).
- [ ] Add `returnerName`/`actualReturnDate` (strict `YYYY-MM-DD`)/`note` inputs to the Return creation form.
- [ ] Add a `condition` selector (`good`/`damaged`/`lost`) to each return line, with a conditionally-required `remark` field when `damaged` is selected (client-side mirror of the backend's two-layer validation, §3).
- [ ] Add `customerPhone`/`customerTaxId`/`customerAddress`/`paymentMethod`/`note` inputs to the Sale creation form.
- [ ] Build a Damaged Items list screen (`GET /inventory/damaged-items`) — live-verified response shape (§5/§8).
- [ ] Build a Damaged Item detail view including its `history` array — contract is source-verified only; confirm the bundled response shape against a live call before shipping (§12 item 4).
- [ ] Build `mark-good`/`deactivate` actions, gated client-side on the user's `damaged_items.manage` permission (role list in §7) — **mark this UI provisional** until a backend round confirms the success path end-to-end (§12 items 1–2).
- [ ] Render `remark` prominently on return-line/damaged-item displays, including recognizing the `[AUTO-WITHHELD]` marker as a distinct, system-generated explanation rather than free-text (§4/§9).
- [ ] Do not expect an `errorCode` on a `404` response (§8).
- [ ] Do not build any role-based gating on the approve/reject actions themselves — none exists on the backend (§7/§9).
