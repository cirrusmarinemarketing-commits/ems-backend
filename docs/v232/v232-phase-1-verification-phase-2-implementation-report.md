# v232 — Phase 1 Verification + Phase 2 Backend Workflow Implementation Report

## 1. Phase 1 verification results (all 10 fields)

Re-inspected fresh this round (not relying on the prior implementation report), by directly reading the current content of every file Phase 1 touched:

- `requisitions/dto/create-requisition.dto.ts`, `requisitions/entities/requisition.entity.ts`, `requisitions/requisitions.service.ts` — `borrowerName`/`note`: **VERIFIED, unchanged, no defects.** Both fields present on the DTO (optional, `@IsString()`), both columns present on the entity (`text`, nullable), both persisted in `createRequisition()` with `?? null`. `requestedBy` still resolved exclusively from `@CurrentUser()`/JWT; no identity field exists on the DTO.
- `returns/dto/create-return.dto.ts`, `returns/entities/return.entity.ts`, `returns/returns.service.ts` — `returnerName`/`actualReturnDate`/`note`: **VERIFIED, unchanged, no defects.** `actualReturnDate` still validated with both `@IsDateString()` and `@Matches(/^\d{4}-\d{2}-\d{2}$/)` (the fix from the prior round, confirmed still present).
- `sales/dto/create-sale.dto.ts`, `sales/entities/sale.entity.ts`, `sales/sales.service.ts` — `customerPhone`/`customerTaxId`/`customerAddress`/`paymentMethod`/`note`: **VERIFIED, unchanged, no defects.** `note` remains a separate column/DTO property/service assignment from `vesselName`, never cross-read.
- Migration `1796186000000-InventoryDocumentFieldsV232.ts`: **VERIFIED present and unmodified** (72 lines, matching the Phase 1 report's own description; grepped for its 10 column names across both its `up()`/`down()`).
- GET serialization: `findAll()`/`findOne()` in all three modules still return the entity object directly (plus `attachUserNames()`-resolved `*ByName` fields) — every new column is included automatically, re-confirmed by reading all three services' find methods again this round.
- Backward compatibility: every new field remains `?? null` on omission, at both the DTO and service layers, for every one of the 10 fields.

**No defects were found in Phase 1.** No file listed above needed any correction this round.

## 2. Defects found and corrections made

None in Phase 1 (see §1). One internal defect was found and fixed in this round's own Phase 2 work before it was finalized — not a defect in prior work:

- **Caught via self-review before finalizing**: the first draft of the new `returns_on_status_change()` trigger body (written for Part 2) copied its `actor`/`created_by` values from `NEW.approved_by`, matching the *original* 2026-11-19 version of this function as it appeared in `1788538000000-InventoryRedesignRequests.ts`. Before finalizing, `1788539000000-InventoryReviewColumns.ts` was read directly and found to have **already renamed** `inventory.returns.approved_by`/`approved_at` to `reviewed_by`/`reviewed_at`, and to have already redefined this same function to use `NEW.reviewed_by`. The live, current version of this trigger uses `reviewed_by`, not `approved_by` — using the stale name would have made the new trigger body reference a column that no longer exists, breaking return approval entirely the first time it ran. Fixed by rebuilding both the new `up()` body and the `down()` restoration body on top of the `1788539000000` version (`NEW.reviewed_by`) instead of the original. Documented directly in the new migration's own comments so a future reader does not repeat the mistake.

## 3. Phase 2 architecture and workflow decisions

- **Return condition is a plain column on `return_lines`**, not a side table — it belongs to the return line itself, exactly like the pre-existing `quantity` column, and every historical row gets `'good'` by default (preserving this table's own pre-existing behavior of unconditional full credit).
- **A damaged quantity gets its own quarantine record** (`inventory.damaged_items`), deliberately **separate from the master `inventory.items.is_active` flag** (which already existed, from `1796183000000-InventoryItemActivationAndReorderPoint`, but was never enforced anywhere in this codebase before this round). These are two different concepts at two different granularities: `is_active` is a part-type-wide flag (if false, *no* quantity of that part — good, damaged, or otherwise — can be issued); a `damaged_items` row tracks *one specific returned quantity's own lifecycle* (a part can have 97 good units in stock and 3 units independently tracked here as damaged at the same time). Conflating them would have broken that scenario. This is the task's own explicit "keep these concepts separate" instruction, applied concretely.
- **The trigger creates `damaged_items` rows; the application only transitions them.** `inventory.returns_on_status_change()` is the only code path that ever INSERTs into `damaged_items` (at return-approval time, atomically with the rest of that approval). `DamagedItemsService` has no `create()` method at all — only `markGood()` and `deactivate()`, both scoped to rows currently in `'damaged'` status. This follows the task's own instruction: "If existing database triggers perform stock restoration, update the trigger logic... rather than silently relying on application-level checks."
- **`'lost'` has no lifecycle.** Only `'damaged'` return lines get a `damaged_items` row — `'lost'` simply never posts a ledger credit, with no further tracking needed beyond the return line's own `condition`/`remark`, since there is no physical item to later reclassify.
- **A deliberate design decision, documented in full in the migration's own comments**: Part 2.3 lists "deactivated inventory cannot be restored to available stock" as a bullet separate from the damaged/lost one immediately before it. Read literally, this is not fully satisfied merely by `damaged_items.status = 'deactivated'` (which would make that bullet true by construction, redundantly). The replaced trigger therefore **also checks `inventory.items.is_active` for the `'good'` branch**: a good-condition return against a now-deactivated part is still approved and still recorded with `condition = 'good'` on its own line (the return itself is not rejected), but no `stock_ledger` credit is posted. The one plausible alternative reading (that the bullet only restates `damaged_items.deactivated`) was considered and rejected as the less complete interpretation — see §15 for why this is flagged for approval rather than treated as settled.
- **`DamagedItemsService.markGood()` fails loudly (400) when the master part is inactive; the trigger fails silently (skips the credit) for the same condition.** This asymmetry is deliberate: the trigger processes a whole batch of return lines in one atomic approval, and aborting the entire approval over one line's non-credit would be disproportionate; `markGood()` is a single, deliberate, explicit action with one purpose (restore this quantity), so failing with a clear reason when that purpose cannot be fulfilled is more useful than silently "succeeding" at a status change with no actual stock effect.
- **A new sibling module (`DamagedItemsModule`), not folded into `ReturnsModule`** — same precedent `LowStockAlertsModule` already set for a self-contained new Inventory feature with its own controller routes and permission.

## 4. Database schema and migration changes

Two new, additive migrations, neither executed:

**`1796187000000-ReturnConditionAndDamagedItems.ts`:**
- `inventory.return_lines`: `+ condition inventory.return_line_condition NOT NULL DEFAULT 'good'`, `+ remark text` (nullable), `+ CONSTRAINT return_lines_damaged_requires_remark CHECK (condition <> 'damaged' OR (remark IS NOT NULL AND length(btrim(remark)) > 0))`.
- New type `inventory.return_line_condition` (`'good'`, `'damaged'`, `'lost'`).
- New type `inventory.damaged_item_status` (`'damaged'`, `'good'`, `'deactivated'`).
- New table `inventory.damaged_items` (`id`, `return_line_id` UNIQUE FK → `return_lines`, `part_id` FK → `items`, `lot_id` FK → `lots`, `quantity`, `remark` NOT NULL, `status` DEFAULT `'damaged'`, `created_at`, `created_by` FK → `core.users`), plus 2 indexes (`part_id`, `status`).
- New table `inventory.damaged_item_status_history` (`id`, `damaged_item_id` FK CASCADE → `damaged_items`, `from_status` nullable, `to_status`, `changed_by` FK → `core.users`, `changed_at`), plus 1 index (`damaged_item_id`).
- `inventory.returns_on_status_change()` replaced (full new body, same name/trigger binding — see §7).
- `down()`: restores the trigger to the exact `1788539000000` version first, then drops everything else in dependency order (history table → damaged_items table → its enum type → the CHECK constraint → the two `return_lines` columns → the condition enum type).

**`1796188000000-DamagedItemsPermission.ts`:**
- New module row `damaged_items` in `core.modules`.
- New permission row `damaged_items.manage` (action `'update'`, domain `'field'`) in `core.permissions`, under that module.
- **No `core.role_permissions` row is inserted** — see §9/§15.
- `down()`: deletes the module, which cascades to the permission row and (if ever granted) any role grant.

Backward compatibility: every existing `return_lines` row gets `condition = 'good'` automatically (constant default, no manual backfill, no table rewrite in modern Postgres); no existing column, index, trigger, or row is altered destructively anywhere in either migration.

## 5. Return condition and remark validation rules

Enforced in **two independent layers** (defense in depth, matching this project's own established pattern of also enforcing rules like approval-immutability at the database level):

1. **DTO** (`CreateReturnLineDto` in `create-return.dto.ts`): `condition?` is optional (`@IsIn(['good','damaged','lost'])` — rejects anything else, including e.g. `'scrapped'`); `remark?` is required and must contain at least one non-whitespace character (`@ValidateIf` scoped to `condition === 'damaged'`, `@IsNotEmpty()`, `@Matches(/\S/)`) only when `condition === 'damaged'` — a `'good'` or `'lost'` line, or one that omits `condition` entirely (defaults to `'good'`), is never required to supply one.
2. **Database** (`return_lines_damaged_requires_remark` CHECK constraint): `condition <> 'damaged' OR (remark IS NOT NULL AND length(btrim(remark)) > 0)` — the same rule, independently, as a backstop against any insert path that bypasses the DTO. A violation surfaces as a clean 400 through the existing `rethrowDbError()` utility (its `CHECK_VIOLATION`/`23514` branch), with no new error-handling code needed.

An omitted `condition` defaults to `'good'` at both the database-column level and explicitly again in `returns.service.ts::createReturn()` (`lineDto.condition ?? ReturnLineCondition.GOOD`), so persisted behavior is never ambiguous between "caller didn't send it" and "the column default applied."

## 6. Inventory availability and deactivation behavior

Three distinct concepts, kept distinct per the task's own instruction:

- **Return condition** (`return_lines.condition`): recorded once, at return submission, immutable afterward (the pre-existing `block_mutation_of_approved_return_line` trigger already prevents editing an approved return's lines — untouched by this round).
- **Damaged-item lifecycle** (`damaged_items.status`): `'damaged'` (quarantined, not available) → `'good'` (restored, via `markGood()`, which posts the deferred ledger credit) **or** → `'deactivated'` (permanent, via `deactivate()`, never credited, never reversible by this feature). Both transitions require the row to currently be `'damaged'` — there is no `'good'` → `'deactivated'` path (once credited, a quantity is indistinguishable from ordinary stock in its lot; "un-crediting" it would be a stock adjustment, an existing, separate mechanism, not this feature's concern) and no transition at all once `'deactivated'` (permanent, by construction — no code path anywhere credits a deactivated row).
- **Master-item deactivation** (`inventory.items.is_active`, pre-existing): now enforced for the first time anywhere in this codebase, at issue time in `requisitions.service.ts`/`sales.service.ts`, and also checked by the replaced trigger's `'good'`-branch credit decision and by `markGood()` (see §3/§7/§8).

Every status transition is recorded in `damaged_item_status_history` with `from_status`, `to_status`, `changed_by` (the authenticated actor), and a server-generated `changed_at` timestamp — including the initial `'damaged'` creation event (`from_status = NULL`). The original damaged remark is preserved on `damaged_items.remark` (copied from the return line at creation time) for the life of the record, regardless of how many times its status later changes.

## 7. Stock restoration and trigger changes

`inventory.returns_on_status_change()` was replaced (new migration, not an edit to the historical one) to branch on the return line's `condition` and the part's `is_active` flag:

- **`condition = 'good'` AND part `is_active`**: posts the `stock_ledger` credit, exactly as before this round.
- **`condition = 'good'` AND part NOT `is_active`**: the return line is still approved and still recorded as `'good'`, but **no ledger credit is posted** (see §3's design decision).
- **`condition = 'damaged'`**: no ledger credit; instead, one `damaged_items` row is inserted (carrying the resolved credit lot, the remark, status `'damaged'`) and one `damaged_item_status_history` row (the initial `NULL → 'damaged'` transition).
- **`condition = 'lost'`**: no ledger credit, no further record beyond the return line itself.

The pre-existing return-policy (`full`/`partial`/`none`) and cumulative-already-returned-quantity validation is **unchanged and applies uniformly to all three conditions** — a `'lost'` or `'damaged'` return still counts toward "how much of this line has been returned," consistent with the idea that the returner is still truthfully surrendering the physical item regardless of its condition. "Stock cannot be credited twice" is satisfied by construction for the trigger path (each return line is processed exactly once, inside one `BEFORE UPDATE` transaction, and `block_mutation_of_approved_header`/`block_mutation_of_approved_return_line` already prevent a second approval of the same return) and, for the `markGood()` path, by a row lock (`lock: { mode: 'pessimistic_write' }`) plus a status guard (`status !== 'damaged'` throws before anything is written) inside one database transaction — so two concurrent `markGood()` calls on the same row cannot both pass the guard and both post a credit.

## 8. Issue/usage protection

- **Damaged and lost return quantities are protected by construction, with no new runtime check needed anywhere in the issue path**: since they are never posted to `stock_ledger` in the first place, the existing FIFO reservation mechanism (`fifo_reserve()`, driven purely by `part_lot_balances`/`part_balances_available`, both derived from the ledger) can never see them as available, let alone reserve or issue them.
- **A `'good'` return of a now-deactivated part** is likewise never credited (§7), so the same protection extends to it automatically.
- **Master-item deactivation is now enforced at issue time**: `requisitions.service.ts::createRequisition()` and `sales.service.ts::createSale()` both now check `part.isActive` immediately after loading the part and before anything is reserved or saved, throwing `BadRequestException` (`errorCode: 'PART_INACTIVE'`) if false. This is the one place this round adds an explicit runtime check, because `is_active` previously had zero enforcement anywhere — not because damaged/lost/deactivated-quarantine quantities needed one (they already couldn't be issued, by construction).
- **Returns themselves are not blocked by any of this** — a returner can still document returning a physical item of a deactivated part; only the *crediting* of that quantity is withheld, never the return transaction itself.

## 9. Authorization and permission changes

- **New permission key: `damaged_items.manage`** (two-segment `module.action`, matching this codebase's dominant convention — the one three-segment exception elsewhere, `inventory.alerts.manage`, was a literal instruction from that other task, not the general pattern). Created via `1796188000000-DamagedItemsPermission.ts`, under a new `damaged_items` module, with `action` cast to `'update'` (the closest existing enum fit — `core.permission_action` has no `'manage'` value, and `action` has zero runtime authorization effect, confirmed by the same reasoning `1796185000000-LowStockAlertsModule.ts`'s own comment already established for an identical situation).
- **Covers both lifecycle actions as one permission**, not two — `markGood`/`deactivate` are the same class of "authorized user resolves a damaged item" capability; splitting them would be unnecessary granularity this task did not ask for.
- **No role was granted this permission.** `core.role_permissions` was not touched by this migration — this is an explicit, deferred decision (see §15), following the exact same "create the code, defer the grant" two-step pattern this codebase already uses (e.g. `1788531000000-SalesRevisePermission.ts`).
- **Intended roles, documented but not yet granted**: Admin, Manager, Owner — mirroring `1788512000000-InventorySysPermissionCodes.ts`'s own precedent for `stock_operations.create`/`stock_adjustments.create` ("no approval workflow exists for either action... Admin/Manager/Owner only"), since resolving a damaged item is the same class of unsupervised, irreversible inventory action.
- GET routes on the new `DamagedItemsController` reuse the existing `requisitions.read` permission (same precedent `ReturnsController`/`SalesController` already set, rather than minting a new read-only code).
- `requisitions.create`/`sales.create` permission checks on the existing create routes are **unchanged** — the new `isActive` check is a business-rule guard inside the service, not a new permission.

## 10. Files created and modified

**Created:**
- `ems-backend/apps/ems-api/src/database/migrations/1796187000000-ReturnConditionAndDamagedItems.ts`
- `ems-backend/apps/ems-api/src/database/migrations/1796188000000-DamagedItemsPermission.ts`
- `ems-backend/apps/ems-api/src/modules/inventory/damaged-items/entities/damaged-item.entity.ts`
- `ems-backend/apps/ems-api/src/modules/inventory/damaged-items/entities/damaged-item-status-history.entity.ts`
- `ems-backend/apps/ems-api/src/modules/inventory/damaged-items/damaged-items.service.ts`
- `ems-backend/apps/ems-api/src/modules/inventory/damaged-items/damaged-items.controller.ts`
- `ems-backend/apps/ems-api/src/modules/inventory/damaged-items/damaged-items.module.ts`
- `ems-backend/apps/ems-api/src/modules/inventory/damaged-items/damaged-items.service.spec.ts`
- `ems-backend/apps/ems-api/src/modules/inventory/returns/dto/return-condition.dto.spec.ts`
- `ems-backend/apps/ems-api/src/modules/inventory/requisitions/item-activation.service.spec.ts`
- `ems-backend/apps/ems-api/src/modules/inventory/sales/item-activation.service.spec.ts`
- `ems-backend/docs/v232/v232-phase-1-verification-phase-2-implementation-report.md` (this report)

**Modified:**
- `ems-backend/apps/ems-api/src/modules/inventory/returns/entities/return-line.entity.ts` — added `ReturnLineCondition` enum, `condition`/`remark` columns.
- `ems-backend/apps/ems-api/src/modules/inventory/returns/dto/create-return.dto.ts` — added `condition?`/`remark?` to `CreateReturnLineDto`.
- `ems-backend/apps/ems-api/src/modules/inventory/returns/returns.service.ts` — `createReturn()` now persists `condition`/`remark`.
- `ems-backend/apps/ems-api/src/modules/inventory/requisitions/requisitions.service.ts` — `createRequisition()` now rejects a deactivated part's line.
- `ems-backend/apps/ems-api/src/modules/inventory/sales/sales.service.ts` — `createSale()` now rejects a deactivated part's line.
- `ems-backend/apps/ems-api/src/modules/inventory/inventory.module.ts` — registers `DamagedItemsModule`.

**Explicitly not modified:** any Phase 1 file (§1, verified clean); `return-lines_check_ownership`/`block_mutation_of_approved_*` triggers; `requisitions.controller.ts`/`sales.controller.ts`/`returns.controller.ts`; any historical migration file; any Stock System frontend file; any `.env` file; any file outside `ems-backend`.

## 11. Tests executed and exact results

All run via Node's built-in test runner (`node --test -r ts-node/register -r tsconfig-paths/register`) — no Jest in this package, no database connection opened by any test.

- **New this round (23 tests):**
  - `returns/dto/return-condition.dto.spec.ts` — 11 tests: condition omission/defaulting, `@IsIn` rejection of an unsupported value, damaged-requires-remark (missing / empty-string / whitespace-only all rejected), a mixed good+damaged+lost multi-line request validating independently, one damaged line without a remark failing even when sibling lines are fine.
  - `damaged-items/damaged-items.service.spec.ts` — 8 tests: `markGood()`/`deactivate()` 404 on missing row; both reject a non-`'damaged'` status with `errorCode: 'DAMAGED_ITEM_NOT_DAMAGED'`, saving/crediting nothing; `markGood()` additionally rejects an inactive part with `errorCode: 'DAMAGED_ITEM_PART_INACTIVE'`, saving/crediting nothing; the success path for each posts exactly the expected ledger row / history row, with the correct actor.
  - `requisitions/item-activation.service.spec.ts` — 2 tests: a deactivated part's line is rejected (`errorCode: 'PART_INACTIVE'`) before any line is saved; an active part's line still succeeds, unchanged from before this round.
  - `sales/item-activation.service.spec.ts` — 2 tests: same two cases for `createSale()`.
  - Exact count: `23 / 23 passing`, 0 failing.
- **Full non-integration inventory-module regression run** (every `*.spec.ts` under `modules/inventory` except files named `*integration*`/`*audit*`, 16 files total, including every Phase 1 spec and every pre-existing one): **`tests 117 / pass 117 / fail 0`.** This confirms zero regressions anywhere in the inventory module from either this round's or the prior round's changes.

## 12. TypeScript check results

`npx tsc --noEmit -p tsconfig.json`, run after every batch of edits this round: **zero new errors** in any file this round created or modified. The same **31 pre-existing errors**, in the same unrelated files (`modules/job-parts/*`, `modules/user-access/user-access.service.spec.ts`), already present before this round's work began, remain byte-for-byte identical (diffed directly against the pre-change baseline) — confirmed unrelated to this feature, reported per "report unrelated issues separately without fixing them," not touched.

## 13. NOT TESTED (explicit list)

Everything below requires a real Postgres connection, which this task's own restrictions forbid this round ("Do not execute database queries," "Do not connect to or modify the Live DB"):

- **The migration's `up()`/`down()` were never executed**, against Live DB, a scratch DB, or any other database — their SQL was reviewed by direct reading only.
- **The replaced `returns_on_status_change()` trigger's actual runtime behavior**: whether a `'good'` return genuinely posts exactly one ledger credit; whether `'damaged'`/`'lost'` genuinely post none; whether a `'good'` return against a deactivated part genuinely withholds its credit; whether the return-policy/cumulative-quantity validation still behaves correctly across multiple partial return lines against the same requisition line. All of this is PL/pgSQL that only a real database can execute — read and reasoned through line by line, not run.
- **The `return_lines_damaged_requires_remark` CHECK constraint's actual enforcement** at the database level (only its DTO-level equivalent was run).
- **`markGood()`/`deactivate()`'s actual row lock and transaction behavior** under real concurrency, and their actual `stock_ledger` INSERT (the service-level tests use a fake repository that records what *would* be saved/inserted, not a real one).
- **The new `damaged_items`/`damaged_item_status_history` tables' actual foreign keys, unique constraint, and indexes** — reviewed by reading the DDL only.
- **`DamagedItemStatusHistory.changedAt` relies on the database's `DEFAULT now()`**: the entity declares it as a plain `@Column`, not `@CreateDateColumn`, and the service never sets it explicitly — TypeORM's standard behavior is to omit an `undefined` property from the generated INSERT (letting the column default apply) rather than send an explicit `NULL`, but this assumption has not been verified against a real INSERT; the fake-repository unit tests cannot exercise SQL generation at all.
- **Any live HTTP request/response** through `DamagedItemsController`'s new routes, or the modified `requisitions`/`sales`/`returns` create routes — no NestJS application instance was started.
- **The new permission's actual authorization effect** (`PermissionGuard` reading `damaged_items.manage` off real route metadata against a real `core.permissions` row) — not re-verified this round; this exact mechanism was already unit-tested for a different permission in `low-stock-alerts-controller-guard.spec.ts`, which this round's own full regression run re-confirmed still passes, but that is not equivalent to testing this new permission's own metadata.
- **Whether the global `ValidationPipe`'s `forbidNonWhitelisted: true`** would reject a client-supplied `condition`/`remark` value shaped unexpectedly — requires a running app.

## 14. Confirmation

**No migration was executed. No database of any kind (Live DB or otherwise) was connected to, queried, or modified at any point this round.** Both new migration files were created and reviewed as source code only. `cirrus_db` was not touched. No `.env` file was read, modified, or had any content disclosed. No Stock System frontend file was read for editing purposes or modified. No Git operation of any kind was performed. No historical migration file was edited — the trigger change is a `CREATE OR REPLACE FUNCTION` in a brand-new migration, not an edit to `1788538000000` or `1788539000000`.

## 15. Remaining blockers and decisions requiring approval

- **Role grant for `damaged_items.manage`**: the permission code exists; no role has been granted it. Documented intended roles (Admin/Manager/Owner, §9) are a recommendation based on direct precedent, not a decision already made — granting it requires a separate, explicit approval and its own migration (inserting into `core.role_permissions`), per this task's own "do not silently assign it to every role."
- **The "deactivated master item blocks a good-return credit" design decision (§3, §7)** is this report's own best reading of Part 2.3's wording, arrived at by direct reasoning and cross-checked against the one alternative reading — but it is a genuine interpretive judgment call on an ambiguous requirement, not a fact verified against the task's own further clarification. If the intended meaning was narrower (i.e., that bullet was only restating `damaged_items.deactivated`'s own trivial guarantee), the `is_active` check added to the `'good'` branch of the trigger and to `markGood()` would need to be removed — a one-paragraph trigger edit, not a redesign, but worth confirming before this migration is ever run against a real database.
- **A separate, standalone traceability gap that exists regardless of which reading above turns out correct**: when the trigger silently withholds a credit (a `'good'`-condition return against an inactive part), nothing in any GET response — the return, its lines, anywhere — indicates that this happened. Someone looking at an approved return with `condition: 'good'` has no way to tell, via the API, why the quantity never showed up in available stock. Consistent with the same "avoid scope creep" reasoning already applied to the Phase 1 `vesselName` bug (no new field was added there to flag a mapping issue either), no `creditedToStock`-style field was added here — but unlike that case, this one has no existing ledger-correlation workaround as clean as "query `stock_ledger` directly," since the absence of a row is exactly the signal, which is harder to surface without a dedicated field. Flagging this as its own decision point: whether this traceability gap needs a fix is a separate question from whether the `is_active` check itself is correctly scoped.
- **No actual database verification of any of this round's SQL has occurred** (§13) — before this migration is executed against even a scratch database, the recommended next step is running it there first and exercising the full return → damaged → markGood/deactivate lifecycle end-to-end, exactly as this task's own "Phase 3" framing implies but this round's restrictions do not permit.
- **The Stock System frontend does not yet send `condition`/`remark` on return lines at all** (confirmed by the prior round's re-audit) — wiring the frontend to actually collect and send them is separate, unstarted work, explicitly out of this round's "backend implementation only" scope.
