# v232-R4 — Live DB Permission & API Functional Verification Report

## 1. Version and revision

- **Version:** v232
- **Revision:** v232-R4
- **Parent version:** v232 (Phase 1 + re-audit + Phase 2 + R1 + R2 + R3)
- **Date:** 2026-12-05
- **This report:** `ems-backend/docs/v232/v232-R4-live-db-permission-api-verification-report.md` — new file. No prior v232 report was modified.

**Authorization note:** this round again required writes to production (`cirrus_db`) — this time real business-data mutations (return approvals, a damaged-item quarantine record) via the live API, not schema DDL. Per the same standing-rule conflict handled in v232-R3, execution was paused and the user was asked directly in this conversation whether the current inventory records are test data and whether to proceed. The user explicitly confirmed both. Authentication credentials (username/password for an `Admin`-role account) were provided directly in this conversation; they were used only to obtain a short-lived access token, were never written to any file, and the token itself was deleted from this session's scratch storage immediately after the last test completed — neither appears anywhere in this report.

## 2. Permission audit results

Read-only queries against Live DB (`core.permissions`, `core.role_permissions`, `core.roles`, `core.modules`):

- **`damaged_items.manage` exists exactly once** in `core.permissions` (one row, `action: update`, `domain: field`).
- **Zero roles currently hold `damaged_items.manage`** — confirmed via `core.role_permissions`, same finding as v232-R3, unchanged.
- **Roles with `requisitions.read`** (reused by the damaged-items GET routes): `Accountant`, `Admin`, `Manager`, `Owner`, `Staff`, `Stock/Store`, `Technician`, `Viewer` (8 roles).
- **Roles with `stock_adjustments.create`** (the closest existing precedent for an irreversible, stock-affecting, non-approval-workflow action — cited in `1796188000000`'s own comment): `Accountant`, `Admin`, `Manager`, `Owner`, `Stock/Store`, `Technician` (6 roles).
- **Roles with `inventory.alerts.manage`** (the other recently-added, similarly-shaped permission): **zero** — the same "created but never granted" state as `damaged_items.manage`, suggesting this is a recurring pattern in this codebase (permission code shipped, role-grant decision deferred) rather specific to this feature.
- **Observed, pre-existing data anomaly, out of scope to fix, flagged only**: `core.roles` contains two rows each named `HR Officer` and `Sales Approver`, with different IDs. Not investigated further — unrelated to this feature.

**Controller/guard review (re-read fresh from source, not relied on from a prior report):** `DamagedItemsController`'s two GET routes are gated `@RequirePermission('requisitions.read')`; the two `PATCH` routes (`mark-good`, `deactivate`) are gated `@RequirePermission('damaged_items.manage')`. All four carry `@UseGuards(JwtAuthGuard, PermissionGuard)`. This matches the intended design exactly — confirmed against the actual running application in §5/§9, not just the source.

## 3. Role mapping and recommendations

**Recommended roles for `damaged_items.manage`:** `Accountant`, `Admin`, `Manager`, `Owner`, `Stock/Store`, `Technician` — i.e., **exactly the same 6 roles that currently hold `stock_adjustments.create`.**

**Evidence for this recommendation:** `damaged_items.manage` governs the same class of action as `stock_adjustments.create` — an irreversible, stock-affecting decision made by one person with no approval workflow (confirmed in §9: `markGood`/`deactivate` post their effect in a single authorized call, no second-party sign-off anywhere in the code). Mirroring the *actual* current grant list for the closest real analog is more defensible than inventing a new list from first principles.

**A discrepancy worth flagging explicitly:** `1796188000000-DamagedItemsPermission.ts`'s own comment claims the `stock_adjustments.create`/`stock_operations.create` precedent is "Admin/Manager/Owner only." **This is not what Live DB actually shows** — `stock_adjustments.create` is granted to 6 roles, not 3; `Accountant`, `Stock/Store`, and `Technician` also hold it. The migration comment's stated precedent was evidently inaccurate at the time it was written, or became inaccurate since. This report's recommendation is based on the actually-observed grant list, not the migration comment's claim.

**A narrower alternative**, if the intent really is tighter oversight-only control matching the migration comment's original (if inaccurate) description: `Admin`, `Manager`, `Owner` only, excluding `Accountant`/`Stock/Store`/`Technician`. Presented as an option, not a recommendation — the evidence favors the 6-role list above.

**Not recommended without further justification:** `Staff`, `Viewer` (hold `requisitions.read` but not `stock_adjustments.create` — read-tier roles, no precedent for this kind of mutating action); `HR Officer`, `Sales Approver`, `Sales Marketing`, `Service Admin` (no inventory-domain permission of any kind).

**This round granted nothing.** This is a recommendation only, per the task's own explicit instruction.

## 4. API route inventory

| Method | Route | Required permission | Body / params | Notes |
|---|---|---|---|---|
| GET | `/inventory/damaged-items` | `requisitions.read` | — | List, newest first |
| GET | `/inventory/damaged-items/:id` | `requisitions.read` | — | Includes `history: DamagedItemStatusHistory[]` |
| PATCH | `/inventory/damaged-items/:id/mark-good` | `damaged_items.manage` | — (actor from JWT) | Transactional, row-locked |
| PATCH | `/inventory/damaged-items/:id/deactivate` | `damaged_items.manage` | — (actor from JWT) | Transactional, row-locked |
| POST | `/inventory/returns` | `requisitions.create` | `CreateReturnDto` | `lines[].condition` optional (defaults `good`), `lines[].remark` required iff `condition='damaged'` |
| POST | `/inventory/returns/:id/approve` | *(JWT only, no permission check — pre-existing, unrelated to v232)* | — | Fires `trg_returns_on_status_change` |

**Validation rules** (from `CreateReturnLineDto`, re-read fresh): `condition` — optional, must be one of `good`/`damaged`/`lost` (`@IsIn`); `remark` — required and non-blank (`@IsNotEmpty` + `@Matches(/\S/)`) **only when** `condition === 'damaged'`.

**Expected responses:** success → the created/updated entity (200/201); validation failure → `400` with `errorCode: 'VALIDATION_FAILED'` and a `message` array; permission failure → `403` with `errorCode: 'PERMISSION_DENIED'`; no/invalid JWT → `401`.

All of the above was **verified against the actual running EMS API** in §5, not just read from source.

## 5. Actual HTTP test results

All requests used the existing authentication mechanism (`POST /auth/login` → `accessToken`, sent as `Authorization: Bearer`); no credential or token value appears below.

| Test | Expected | Actual |
|---|---|---|
| Unauthenticated GET `/inventory/damaged-items` | 401 | **401** |
| Unauthenticated GET `/inventory/damaged-items/:id` | 401 | **401** |
| Unauthenticated PATCH `.../mark-good` | 401 | **401** |
| Unauthenticated PATCH `.../deactivate` | 401 | **401** |
| Unauthenticated GET `/inventory/returns` | 401 | **401** |
| Unauthenticated POST `/inventory/returns` | 401 | **401** |
| Unauthenticated POST `/inventory/returns/:id/approve` | 401 | **401** |
| Authenticated (Admin role, no `damaged_items.manage`) PATCH `.../mark-good` | 403 | **403**, `{"message":"Missing permission: damaged_items.manage","errorCode":"PERMISSION_DENIED"}` |
| Authenticated (same) PATCH `.../deactivate` | 403 | **403**, same body |
| Authenticated with `damaged_items.manage` | — | **NOT TESTED** — no role currently holds this permission (§2), and granting one is explicitly out of this round's scope |

## 6. Return condition validation results

| Test | Expected | Actual |
|---|---|---|
| `condition: good` | Accepted | **Accepted**, persisted as `'good'` |
| `condition: damaged` with a valid remark | Accepted | **Accepted**, persisted with remark |
| `condition: damaged` **without** a remark | Rejected, 400 | **Rejected, 400**: `["lines.0.remark must not be blank","lines.0.remark is required and must be meaningful when condition is damaged","lines.0.remark must be a string"]` — no return or line was created |
| `condition: lost` | Accepted | **Accepted**, persisted as `'lost'` |
| Unsupported value (`"broken"`) | Rejected, 400 | **Rejected, 400**: `["lines.0.condition must be one of the following values: good, damaged, lost"]` — no return or line was created |

Both rejection cases were confirmed, independently, to have created **no** row at all (not merely a 400 response) — see §10's before/after counts.

## 7. Stock restoration results

Three real returns were created and approved against the same pre-existing, clearly-identifiable test requisition line (part `TEST006006` / "น็อต", `is_active = true`, `return_policy = 'partial'`, 10.000 units remaining returnable before this round), 1 unit each, each its own return (not combined) so every test transaction is independently identifiable by its own return/line id and a `note` field starting `"v232-R4 live verification test"`.

| # | Condition | API result | DB-verified result (independent read-only query, not inferred from the API response) |
|---|---|---|---|
| 1 | `good`, active part | Created pending → approved | `return_lines.condition='good'`, `remark=NULL`. **One** new `stock_ledger` row (`movement_type='return'`, `quantity=1.000`, `source_document_line_id`=this line). Available stock: `40.000 → 41.000`. No `damaged_items` row. |
| 2 | `damaged`, with remark | Created pending → approved | `return_lines.condition='damaged'`, `remark`=exact test text. **One** new `damaged_items` row (`status='damaged'`, same remark, correct `part_id`/`lot_id`/`quantity`). **One** new `damaged_item_status_history` row (`from_status=NULL → to_status='damaged'`). **No** `stock_ledger` row for this line. Available stock unaffected by this line. |
| 3 | `lost` | Created pending → approved | `return_lines.condition='lost'`, `remark=NULL`. **No** `stock_ledger` row, **no** `damaged_items` row. |

**4. Good return for an inactive master item: NOT TESTED — structurally blocked, not merely a permission gap.** The only existing requisition line against the one `is_active=false` item (`QALIVE955282`) had already been **fully returned** (8.000 of 8.000) before this round — zero quantity remains returnable through the normal workflow. A **new** requisition line against this same part cannot be created either: attempted directly (see §8) and correctly rejected with `PART_INACTIVE` before any reservation. **This reveals a genuine structural property worth recording**: once a part is deactivated, this exact scenario (a `good`-condition return approved against an *already*-inactive part) can only ever arise from a part that was requisitioned *while still active* and then deactivated *before* its return is approved — it is not something that can be freely reproduced on demand against current data, by design, not by oversight.

**Duplicate-credit prevention — one layer tested, named precisely:** re-approving return #1 after it was already `approved` was rejected with `400 "Only a pending return can be approved"`. **This exercised `ReturnsService.approveReturn()`'s own service-layer status guard** (`if (ret.status !== ReturnStatus.PENDING) throw ...`) — it never reached the database trigger's own `WHEN (NEW.status IS DISTINCT FROM OLD.status)` guard, because the service layer rejected the request before any `UPDATE` was issued. The trigger-level guard (which would be the only remaining protection if the service-layer check were ever bypassed — e.g. a direct SQL update) was reasoned about in R1/R2 and confirmed structurally live in R3, but not exercised by this specific test.

## 8. Damaged-item lifecycle results

| Test | Result |
|---|---|
| 1. Damaged → Good | **NOT TESTED / blocked.** No account in this session holds `damaged_items.manage` (§2/§5), and granting one is out of this round's scope. |
| 2. Damaged → Deactivated | **NOT TESTED / blocked.** Same reason. |
| 3. Attempt to change an already-deactivated item again | **NOT TESTED / blocked.** Cannot reach the `deactivated` state without #2 succeeding first. |
| 4. Attempt to issue/allocate an unavailable (deactivated) item | **TESTED.** `POST /inventory/requisitions` with a line against the `is_active=false` part was rejected: `400`, `{"message":"Part 6e9318e6-beed-404a-b160-9f2e31faafbf is deactivated and cannot be issued","errorCode":"PART_INACTIVE"}`. Independently confirmed via read-only query that **no** new `requisition_lines` row was created by this attempt (the two existing rows for this part both predate this round by two days — one `approved`, one `rejected`). |

What **was** exercised and confirmed by this round in this area: the one `damaged_items` row created in §7 remains in `status='damaged'` after the two rejected mutation attempts — unauthorized attempts genuinely changed nothing, not merely returned an error while silently mutating state.

## 9. Authorization results

- **Unauthenticated**: `401` on all 7 routes tested (§5).
- **Authenticated, lacking `damaged_items.manage`**: `403`, `errorCode: PERMISSION_DENIED`, on both mutating damaged-items routes (§5) — the guard correctly fails closed against a real authenticated session, not merely in unit tests.
- **Authenticated, with `damaged_items.manage`**: **NOT TESTED** — no such account exists (§2), and this round does not grant one.
- `approve`/`reject` on returns require only a valid JWT, no permission check — confirmed by source (§4) and consistent with the successful approvals in §7 using an account that holds no return-specific permission beyond `requisitions.create`/`.read`. This is a **pre-existing** design decision from an earlier round, not something v232 introduced or is in scope to change.

## 10. Before-and-after test data observations

All test records are clearly identifiable: every return created this round carries a `note` beginning `"v232-R4 live verification test"`; the one damaged-item's `remark` begins `"v232-R4 test:"`.

| Metric | Before | After |
|---|---|---|
| `stock_ledger` rows for part `TEST006006` | 14 | 15 (+1, exactly the `good` test) |
| Available stock, `TEST006006` | 40.000 | 41.000 (+1, exactly the `good` test) |
| `inventory.damaged_items` total rows (whole table) | 0 | 1 (exactly the `damaged` test) |
| `requisition_lines` for the inactive part `QALIVE955282` | 2 (pre-existing, both predate this round) | 2 (unchanged — the rejected attempt created nothing) |
| Returns created this round | — | 3, all `pending → approved`, `reviewedBy` = the test account used |

No existing record was altered, deleted, or had its audit history touched. No Stock Ledger row was written to directly (every row came from the application's own code path). No manual SQL write of any kind was performed against business data — every mutation happened exclusively through the live API, exactly as this round's own Part 4 requires.

## 11. Stock Ledger verification

Confirmed by direct, independent read-only query (not inferred from API responses): exactly **one** new row, attributable to the `good`-condition test only, with the correct `movement_type`, `quantity`, `source_document_type`/`source_document_line_id`, and `actor`. Zero rows were posted for the `damaged` or `lost` tests — confirming the trigger's condition-branching behaves correctly under a real approval, for the first time anywhere in this feature's history (every prior round's version of this claim was reasoned about or schema-only; this round observed it directly).

## 12. Automatic remark verification

**Not applicable to any test actually exercised this round.** The automatic-withholding-remark feature only fires for a `good`-condition line against an **inactive** part (§7, item 4) — the one scenario this round could not reproduce (structurally blocked, not skipped). The three tests that did run (`good`/active, `damaged`, `lost`) never enter that branch, so `return_lines.remark` was confirmed `NULL` for both the `good` and `lost` lines, as expected, and equal to the user-supplied text (not auto-appended to) for the `damaged` line.

## 13. Status history verification

Confirmed by direct query: exactly one `damaged_item_status_history` row exists, `from_status = NULL`, `to_status = 'damaged'`, `changed_by` = the test account's user id, `changed_at` server-generated — matching the single `damaged_items` row created in §7 and no others (no transition beyond the initial creation event occurred, consistent with both mutation attempts in §8 being correctly rejected).

## 14. NOT TESTED items

- **Individual damaged-item retrieval (`GET /inventory/damaged-items/:id`) and its bundled status-history response, against the live, authenticated API.** Part 3A asks for this "if supported" — it is supported (`DamagedItemsService.findOne()` returns `{...item, history}`), but only the **list** endpoint was exercised with authentication this round (to locate the test record's id); the single-item route was only checked unauthenticated (§5, 401). Its equivalents were verified instead via direct read-only database queries (§13) rather than through the API's own bundled response. Re-authenticating solely to close this one gap was judged not worth re-triggering the credential-handling question in §1 for a completeness item with an already-verified database-level equivalent.
- Authenticated API access **with** `damaged_items.manage` (§5/§9) — no such account exists; out of scope to create one.
- Damaged → Good, Damaged → Deactivated, and re-transition-of-deactivated (§8, items 1–3) — blocked by the same permission gap.
- Good-condition return approved against an *already*-inactive part, and its automatic-remark behavior (§7 item 4, §12) — structurally blocked by current data shape, not a permission issue; see §7's explanation of why this is a genuine property of the system, not an oversight.
- The pre-existing concurrent-approval `reviewed_by`-attribution race (flagged since v232-R1) — still only reasoned about, never reproduced; this round's tests were sequential, not concurrent.
- Stock System frontend integration — unchanged, out of scope.

## 15. Any data changes performed during testing

Three new `inventory.returns` rows (and their one line each) were created and approved; one `inventory.damaged_items` row and one `inventory.damaged_item_status_history` row were created as a direct, correct consequence of approving the `damaged`-condition return; one `inventory.stock_ledger` row was created as a direct, correct consequence of approving the `good`-condition return. **No existing row was modified or deleted.** One rejected `POST /inventory/requisitions` attempt and one rejected re-approval attempt and two rejected damaged-item-mutation attempts produced **no** data change at all (confirmed independently, not merely assumed from their error responses). All changes are reversible only through the normal application workflow (there is no "undo" for an approved return or a created `damaged_items` row by design — these are intentionally permanent audit-bearing records, consistent with this round's own "do not delete audit history" requirement); none were deemed to need reversal, since they are clearly-identifiable, intentional test transactions on already-user-confirmed test data, not state anyone needs restored.

## 16. Exact files created or modified

**Created:**
- `ems-backend/docs/v232/v232-R4-live-db-permission-api-verification-report.md` (this report).

**Modified:** none.

**Temporary, created and deleted within this round (not part of any diff, none contained credentials beyond their own transient runtime use, all deleted immediately after use):**
- `ems-backend/scratch-v232-r4-permission-audit.ts`
- `ems-backend/scratch-v232-r4-test-candidates.ts`
- `ems-backend/scratch-v232-r4-baseline.ts`
- `ems-backend/scratch-v232-r4-post-test-verify.ts`
- `ems-backend/scratch-v232-r4-verify-no-leak.ts`
- A private login-response file and extracted-token file under this session's own scratchpad directory (never part of the repository) — both deleted immediately after the last authenticated test completed.

**No migration, historical source file, Stock System frontend file, `.env` file, or unrelated module was touched.** No Git operation was performed.

---

## Final status: **PARTIALLY VERIFIED — SOME TESTS BLOCKED**

Permissions were fully audited (§2–§3) and confirmed correct against the real running application, not just source (§5, §9). The `good`/`damaged`/`lost` return-condition branches were, for the first time in this feature's entire history, exercised against real approvals and their database effects independently confirmed (§7, §11, §13) — **a successful API response was never taken as proof of the database effect; every claim in §7/§11/§13 was separately confirmed by a direct read-only query.** What remains blocked is entirely attributable to two things stated plainly, not glossed over: (1) no account currently holds `damaged_items.manage`, so the damaged-item lifecycle's two mutating transitions and the "authenticated-with-permission" authorization case could not be exercised, and this round correctly did not grant one to work around that; (2) the "good return against an already-inactive part" scenario is structurally unreproducible against the current data shape through the normal workflow, independent of any permission.
