# v232-R6 — Final Live DB Workflow Verification & Frontend Handoff Readiness Report

**CLAUDE.md conflict note:** this report's template asks for "Bangkok date and time." CLAUDE.md's standing rule states reports must not include timestamps and that this overrides any conflicting instruction. Per that override, this report states the date only (2026-12-05) — same resolution as every prior report and log entry this session.

## 1. Version, revision, and test environment

- **Version:** v232, **Revision:** v232-R6. **Date:** 2026-12-05.
- **This report:** `ems-backend/docs/v232/v232-R6-final-workflow-verification-and-frontend-handoff-report.md` — new file. No prior v232 report was modified.
- **Live DB confirmed**: `current_database() = cirrus_db`, same instance used throughout R2–R5.
- **API accessed at** `http://localhost:3000/api/v1/ems` (the same running instance of the production backend confirmed, in every prior round, to be backed by this same `cirrus_db`; the task's stated public URL, `https://api.cirrusmarine.site/api/v1/ems`, was not separately hit — no reason to believe it is a different instance, and hitting it would add external-network exposure with no additional verification value).

## 2. Credential availability — the central constraint of this round

**No existing secure authenticated session was available this round, and none was obtained.** This round's own rules explicitly prohibit asking the user to paste a password or token (a change from R4/R5's practice, which this round's own text supersedes) and require using "an existing secure authenticated session if available." No such session existed: every prior round's token was deliberately deleted from this session's scratchpad immediately after use (by design, to avoid leaving credential material lying around), and no cookie-based SSO session, API key, or service-account mechanism exists in this codebase (checked: `grep` for `apiKey`/`serviceAccount`/`refreshToken` across the auth module found nothing beyond the same login/SSO-cookie flow already used in R4/R5).

**Consequence, stated plainly up front rather than discovered piecemeal below:** every test in Parts A and B, and the authenticated sub-tests of Part C, are **NOT TESTED this round**, per this round's own explicit instruction for exactly this situation ("mark the affected tests NOT TESTED and report the blocker"). This was not worked around by asking for credentials anyway — that path was closed deliberately, by the task's own design.

## 3. Part A — Damaged Item Lifecycle: NOT TESTED (blocked)

**A1 (Damaged → Good) and A2 (Damaged → Deactivated): NOT TESTED.** Blocker: no authenticated session (§2). Creating a second damaged-item test record (as the task allows, "if additional... are needed") would itself require an authenticated `POST /inventory/returns` + approval, so even that fallback is blocked by the same root cause.

**What is and isn't already known, for context:** the sole existing `inventory.damaged_items` row (created in R4, id `c2894ae5-...`, part `TEST006006`) was re-confirmed this round, by direct read-only query, to still be in status `'damaged'`, unchanged since R4/R5 — i.e., it remains available and untouched for a future round with real credentials to use for A1. No damaged-item lifecycle transition (`markGood`/`deactivate`) has been executed against a real row anywhere in this entire feature's history: R1/R2 only unit-tested the service against fake repositories; R4 found no account held the permission; R5 deliberately avoided mutating this one real row (tested authorization via a nonexistent id instead, per R5's own scope restriction). **This is the single most significant gap carried into this report's final assessment (§9).**

## 4. Part B — Automatic Withholding Remark: NOT TESTED (blocked)

**NOT TESTED.** Same blocker as Part A — creating the pending return, deactivating the master item, approving, and restoring the item are each a mutating, authenticated API call. No step of this scenario was attempted.

**What is already known, for context:** the trigger function's live body was confirmed byte-for-byte identical to the approved source in R3 (independent `pg_get_functiondef()` read), and the specific SQL expressions this scenario depends on (the `part_id::text` concatenation, the duplicate-prevention boolean logic) were independently confirmed to evaluate correctly via pure, zero-side-effect `SELECT`s in R2. **Neither of those is a substitute for this scenario's actual end-to-end execution** — a real `good`-condition return, approved while the part is already inactive, producing a withheld credit and an appended remark on a real row — which has never happened anywhere in this feature's history. This is the second major gap in §9.

## 5. Part C — Damaged Item Read APIs

| Test | Result |
|---|---|
| Unauthenticated `GET /inventory/damaged-items` | **401** (re-confirmed fresh this round) |
| Unauthenticated `GET .../{valid-format-nonexistent-id}` | **401** |
| Unauthenticated `GET .../{malformed-id}` (`not-a-uuid`) | **401** — confirms the auth guard runs before any route-param validation; a malformed id never leaks a different status code to an unauthenticated caller |
| Unauthenticated `GET .../` (trailing slash / empty id) | **401** |
| Unauthenticated `PATCH .../mark-good`, `.../deactivate` | **401** (both) |
| Authenticated GET list, correct response shape | **Already VERIFIED in R4** (not re-run this round — no credentials available; citing R4's real, independently-confirmed result rather than re-stating it as new) |
| Authenticated GET individual item + bundled status history | **NOT TESTED** — flagged as a gap in R4's own report and still not closed; blocked by §2 |
| Authenticated, without `damaged_items.manage` | **Already VERIFIED in R4** (403, citing that round's real result) |
| Authenticated, with `damaged_items.manage` | **Partially addressed in R5** via a nonexistent-id probe (404, proving the guard passes) — the *real* list/detail response shape for a permission-holding account was not re-exercised this round; blocked by §2 |

## 6. Part D — Frontend API Contract

All routes below were read directly from current controller/DTO source this round (not carried over from memory of a prior report). **Verified** = independently confirmed via a real HTTP call and/or database check in a cited prior round or this one. **Source-inspection only** = read from code, never independently observed executing.

### Requisitions (`/inventory/requisitions`)
| Method & route | Permission | Key fields | Status |
|---|---|---|---|
| `POST /` | `requisitions.create` | `lines[].partId` (uuid), `lines[].quantity` (number ≥0.001); optional: `evidenceImagePath`, `expectedReturnDate` (ISO date string), `borrowerName`, `note` | `borrowerName`/`note` schema existence **Verified** (R3); live round-trip **source-inspection only** |
| `GET /`, `GET /:id` | `requisitions.read` | — | **Verified** (R4, list+unauthenticated; detail source-inspection only) |
| `PATCH /:id` | `requisitions.create` + caller must be the original requester (service-layer ownership check) | `expectedReturnDate` only | Source-inspection only |
| `POST /:id/approve`, `POST /:id/reject` | **JWT only, no permission check** (deliberate, pre-v232 design) | — | **Verified** indirectly — the issue-time `is_active` guard this calls through was **Verified live** in R4 (`PART_INACTIVE`, 400) |

### Returns (`/inventory/returns`)
| Method & route | Permission | Key fields | Status |
|---|---|---|---|
| `POST /` | `requisitions.create` | `lines[].requisitionLineId` (uuid), `lines[].quantity`, `lines[].condition` (optional, `good`\|`damaged`\|`lost`, default `good`), `lines[].remark` (required and non-blank **iff** `condition='damaged'`); optional: `evidenceImagePath`, `returnerName`, `actualReturnDate` (`YYYY-MM-DD`), `note` | **Verified live** for `condition`/`remark`/`note` (R4); `returnerName`/`actualReturnDate` schema existence **Verified** (R3), live round-trip source-inspection only |
| `GET /`, `GET /:id` | `requisitions.read` | — | **Verified** (R4) |
| `POST /:id/approve` | **JWT only** | — | **Verified live** (R4) — fires the trigger; `good`/`damaged`/`lost` branches each independently confirmed via direct DB query |
| `POST /:id/reject` | **JWT only** | — | Source-inspection only |

### Sales (`/inventory/sales`)
| Method & route | Permission | Key fields | Status |
|---|---|---|---|
| `POST /` | `requisitions.create` | `customerName` (required), `lines[].partId`, `lines[].quantity`, `lines[].soldPrice` (optional); optional: `vesselName`, `evidenceImagePath`, `customerPhone`, `customerTaxId`, `customerAddress`, `paymentMethod`, `note` | Schema existence **Verified** (R3); live round-trip source-inspection only — no sale was created this session |
| `GET /`, `GET /:id` | `requisitions.read` | — | Source-inspection only |
| `POST /:id/approve`, `POST /:id/reject` | **JWT only** | — | Source-inspection only |

### Damaged Items (`/inventory/damaged-items`)
| Method & route | Permission | Key fields / response | Status |
|---|---|---|---|
| `GET /` | `requisitions.read` | Array of `{id, returnLineId, partId, lotId, quantity, remark, status, createdAt, createdBy, createdByName}` | **Verified live** (R4) |
| `GET /:id` | `requisitions.read` | Same shape **plus** `history: DamagedItemStatusHistory[]` (`{id, fromStatus, toStatus, changedBy, changedAt, changedByName}`) | Source-inspection only — never independently exercised live (§5) |
| `PATCH /:id/mark-good` | `damaged_items.manage` | No body. Response: the updated `DamagedItem` (`status: 'good'`). Side effects (source-inspection only — **never executed live**): one `stock_ledger` credit, status history row | **NOT TESTED** (§3) |
| `PATCH /:id/deactivate` | `damaged_items.manage` | No body. Response: the updated `DamagedItem` (`status: 'deactivated'`). No stock credit, ever (source-inspection only) | **NOT TESTED** (§3) |

### Authorization summary (all **Verified live**, R4/R5)
- No/invalid JWT → `401`.
- Valid JWT, missing required permission → `403`, `{"error":"Forbidden","errorCode":"PERMISSION_DENIED"}`.
- Validation failure → `400`, `{"error":"Bad Request","errorCode":"VALIDATION_FAILED","message":[...]}`.
- Business-rule rejection (e.g. inactive part, wrong status for a transition) → `400`, with a feature-specific `errorCode` (`PART_INACTIVE`, `DAMAGED_ITEM_NOT_DAMAGED`, `DAMAGED_ITEM_PART_INACTIVE` — the latter two **source-inspection only**, never triggered live this session).
- Not found → `404`, plain `{"message":"... not found"}` (no `errorCode` field on this one, unlike the others — worth the frontend knowing, since it means not-found can't be distinguished from other unstructured 404s by an `errorCode` check).

### Frontend-relevant limitations not obvious from the contract alone
- **`approve`/`reject` on all three document types require only a valid login, no specific permission** — any authenticated user can approve any pending requisition/return/sale. This is a deliberate, pre-existing design choice from an earlier round, not a v232 gap, but a frontend team building an "approval" screen should know there is no role-based gate to reflect in the UI beyond "is logged in."
- **A `good`-condition return against an already-deactivated part still returns a normal `200`/approved response** — the API gives no error and no explicit signal in the response body that a credit was withheld; the only trace is the appended `[AUTO-WITHHELD]` text inside that return line's own `remark` field. A frontend status screen should render `remark` prominently for this reason, not treat it as optional metadata.
- **The one existing `damaged_items` row structurally cannot be used to test "good return against an inactive part"** (confirmed in R4) — this is a backend/data fact, not a frontend concern, but explains why that specific scenario could not be demonstrated this round either.

## 7. Before/after database verification, stock ledger, and test data (this round)

No business mutation was performed this round. Confirmed by direct, independent read-only query, immediately before writing this report: the one `inventory.damaged_items` row is still `status='damaged'` (unchanged since R4); its one `damaged_item_status_history` row count is still 1 (unchanged); `TEST006006`'s available stock is still `41.000` (unchanged since R4); `QALIVE955282` is still `is_active=false` (unchanged); all six roles from R5 still hold `damaged_items.manage`, no others. **Zero new rows, zero modified rows, zero deleted rows** — nothing in this round touched business data in any way.

## 8. Lifecycle and automatic-remark results

Both **NOT TESTED** — see §3/§4.

## 9. Final Backend Readiness Assessment

| Criterion | Classification | Evidence |
|---|---|---|
| Document fields persistence | **VERIFIED** for schema (all 10 Phase-1 document fields, R3); **live API round-trip confirmed for 1 of 10 only** (`returns.note`, populated in every R4 test return and visible in its response) — the other 9 (`requisitions.borrowerName`/`note`; `returns.returnerName`/`actualReturnDate`; `sales.customerPhone`/`customerTaxId`/`customerAddress`/`paymentMethod`/`note`) have schema existence confirmed but no live `POST` has ever populated them. (`condition`/`remark` are separate Phase-2 return-line fields, not among these 10 — their own live round-trip is covered under "Return condition validation" below, not here.) | Matches §6's own per-field caveats — not a stronger claim than the detail it summarizes |
| Return condition validation | **VERIFIED** | All 3 values + 2 rejection cases, live, DB-independently-confirmed (R4) |
| Good return stock credit | **VERIFIED** | Live, DB-independently-confirmed: +1 ledger row, +1 available stock (R4) |
| Damaged quarantine | **VERIFIED** | Live, DB-independently-confirmed: `damaged_items` + status-history rows created correctly (R4) |
| Lost return behavior | **VERIFIED** | Live, DB-independently-confirmed: zero side effects (R4) |
| Damaged → Good transition | **NOT TESTED** | Never executed against a real row anywhere in this feature's history (§3) |
| Damaged → Deactivated transition | **NOT TESTED** | Same (§3) |
| Duplicate transition protection | **VERIFIED** for return approval (service-layer guard, R4, precisely attributed to that layer per R4's own correction); **NOT TESTED** for `markGood`/`deactivate`'s own guard (§3) — reported as split rather than forced into one label, since the task asks this criterion to cover both |
| Automatic withholding remark | **SOURCE-VERIFIED ONLY** | Trigger body confirmed live and textually correct (R3); underlying SQL expressions confirmed correct via pure `SELECT`s (R2); the full business scenario has never run (§4) |
| Damaged Item read APIs | **VERIFIED** for list + unauthenticated (R4, re-confirmed this round); **NOT TESTED** for authenticated individual-item+history (§5) |
| Permission enforcement | **VERIFIED** | 401/403 live (R4); 403→404-after-grant live transition (R5); grant itself independently DB-verified (R5) |
| API contract completeness (§6) | **SOURCE-VERIFIED ONLY** overall | Authorization/validation/condition behavior is live-verified; several field-level round-trips (sales, requisition document fields) and both lifecycle endpoints' actual response shapes are drawn from source only |

### Overall conclusion: **READY WITH DOCUMENTED LIMITATIONS**

The requisition/return/sale document-field additions, return-condition handling (`good`/`damaged`/`lost`), stock-ledger crediting, damaged-item quarantine creation, and the full permission model are all independently, live-verified against real database state — a frontend team can build against §6's contract for these flows now.

**Two specific, named gaps should not be treated as resolved just because this report exists:** the `markGood`/`deactivate` endpoints (§3) and the automatic-withholding-remark scenario (§4) have **never been executed against a real record, by any round, in this feature's entire history** — only unit-tested against fakes, or reasoned about structurally. Per this round's own Final Rule, this is stated plainly rather than smoothed over: frontend work on the damaged-item management screen (the UI that calls `mark-good`/`deactivate`) and any UI that specifically surfaces the automatic-withholding remark should be built against the documented contract (§6), but treated as **provisional** until a future round with an authenticated test session actually exercises both end-to-end. Everything else in this report supports proceeding now.

## 10. Every file created or modified

**Created:** `ems-backend/docs/v232/v232-R6-final-workflow-verification-and-frontend-handoff-report.md` (this report).

**Modified:** none. No backend source file, frontend file, or migration was touched.

**Temporary, created and deleted within this round:** `ems-backend/scratch-v232-r6-baseline.ts` (one read-only baseline query script).

## 11. All test data changes made this round

**None.** No business mutation was possible or attempted (§2).

## 12. Tests not performed and their exact blockers

- Part A (A1, A2) and Part B, in full — **blocker: no existing authenticated session available, and this round's own rules prohibit obtaining one by asking the user to paste credentials** (§2).
- Part C's authenticated sub-tests (individual-item+history retrieval; re-confirming list/403 under a live session this round specifically) — same blocker; R4's already-real results were cited instead of re-run.
- Part D's field-level live round-trip for Sales and most Requisition document fields — same blocker (no `POST` was possible); schema-level persistence for these fields was independently confirmed live in R3, which is cited instead.

---

**Confirmation:** no credential, password, or token appears anywhere in this report, any command run this round, or any file written this round (none was obtained in the first place). No `.env` file was accessed. No direct SQL modified business data, stock balances, statuses, or audit history — every query this round was `SELECT`-only, under the same read-only-enforced connection pattern used since R2. No migration, permission assignment, user account, backend source file, or frontend file was created, modified, or deleted. No Git operation was performed. No previous v232 report was modified.
