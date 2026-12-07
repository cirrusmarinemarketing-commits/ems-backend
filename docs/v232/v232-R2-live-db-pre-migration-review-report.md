# v232-R2 — Live DB Pre-Migration Review Report

## 1. Version and revision identification

- **Version:** v232
- **Revision:** v232-R2
- **Parent version:** v232 (Phase 1 + Phase 1 re-audit + Phase 2 + R1)
- **Date:** 2026-12-05
- **This report:** `ems-backend/docs/v232/v232-R2-live-db-pre-migration-review-report.md` — new file; no prior v232 report was modified.
- **Database inspected:** the actual Live DB (`cirrus_db`), connected via the existing approved mechanism (the same `DB_HOST`/`DB_PORT`/`DB_USERNAME`/`DB_PASSWORD`/`DB_DATABASE` env vars `apps/ems-api/src/database/data-source.ts` itself reads). Connection was strictly read-only — see §15 for the enforcement mechanism and its verification.

## 2. Source migration review findings

Re-read all four migrations directly from source this round (not relied on from any prior report):

1. `1796186000000-InventoryDocumentFieldsV232.ts` — 10 nullable columns, additive only, across `inventory.requisitions`/`returns`/`sales`. No defect found.
2. `1796187000000-ReturnConditionAndDamagedItems.ts` — `return_lines.condition`/`remark`, the `damaged_items`/`damaged_item_status_history` tables, and the trigger replacement. No defect found; confirmed built on `1788539000000`'s `reviewed_by` version, not the stale `approved_by` original.
3. `1796188000000-DamagedItemsPermission.ts` — permission/module INSERT only, no role grant. No defect found.
4. `1796189000000-AutomaticWithholdingRemark.ts` — the automatic-remark trigger layer. No defect found on this fresh read.

All four `down()` methods were re-traced in both forward and full-reverse order (same conclusion as the v232-R1 report: no live function body ever references an already-dropped object in either direction).

## 3. Actual Live DB migration history

- `schema_migrations` lives in the `public` schema.
- **71 total rows.** The most recently applied migration is `LowStockAlertsModule1796185000000` (timestamp `1796185000000`).
- **None of the four v232 migrations (`1796186000000`–`1796189000000`) appear in the migration history.** All four are **PENDING**.
- No migration-history inconsistency was found: the six migrations immediately preceding the v232 set (`1796180000000`–`1796185000000`) are present, sequential, with no gaps or duplicates.
- **Exact pending sequence:** `1796186000000` → `1796187000000` → `1796188000000` → `1796189000000`, in that order — all four, none already applied, none to be skipped.

## 4. Actual Live DB schema findings

- **`inventory.requisitions`/`returns`/`sales`**: current columns confirmed to **not** include any of migration 186's 10 new columns (`borrower_name`, `note`, `returner_name`, `actual_return_date`, `customer_phone`, `customer_tax_id`, `customer_address`, `payment_method`) — no naming collision.
- **`inventory.return_lines`**: currently only `id`, `return_id`, `requisition_line_id`, `quantity`, `created_at`. `condition`/`remark` do **not** exist yet. The only existing CHECK constraint is `return_lines_quantity_check` — no collision with `return_lines_damaged_requires_remark`.
- **`inventory.items`**: `is_active` (`boolean NOT NULL DEFAULT true`) and `return_policy` (enum) **already exist** — confirms `1796183000000` is already applied. 9 total items, **1 with `is_active = false`**.
- **`inventory.stock_ledger`**: existing columns (`part_id`, `lot_id`, `movement_type`, `quantity`, `source_document_type/id/line_id`, `actor`, `created_at`) match what 187/189's trigger body INSERTs into, plus several unrelated-to-v232 nullable columns (`item_id`, `performed_by`, `created_by`, `reference_id`, `reference_type`, `notes`, `warehouse_id`) added by other, unrelated migrations — purely additive, no conflict.
- **`inventory.damaged_items`/`damaged_item_status_history`**: do **not** exist yet (absent from `information_schema.tables`) — confirms `1796187000000` not applied; no naming collision risk.
- **`inventory.return_line_condition`/`damaged_item_status` enum types**: do **not** exist yet.
- **`inventory.lots`** (FK target for `damaged_items.lot_id`) — confirmed to exist.

No schema drift or naming collision was found anywhere that would block any of the four migrations from running cleanly.

## 5. Actual trigger and function comparison

- **Live `inventory.returns_on_status_change()`** was read via `pg_get_functiondef()` and compared line-by-line against all three known versions. It is **exactly** the pre-v232 original (the same version both `1796187000000.down()` and `1796189000000.down()` restore to): no `condition`/`is_active` branching, no `damaged_items` logic, unconditional single-branch credit. It already uses `NEW.reviewed_by` (confirms `1788539000000` is live).
- **`trg_returns_on_status_change`**: `BEFORE UPDATE ON inventory.returns FOR EACH ROW WHEN ((new.status IS DISTINCT FROM old.status))`, enabled. Confirms the WHEN-clause double-credit guard relied on throughout prior rounds' reasoning is real and live, not assumed.
- **`trg_returns_block_approved_mutation`** (function `block_mutation_of_approved_header`), `BEFORE DELETE OR UPDATE`, enabled.
- **On `return_lines`**: `trg_return_lines_check_ownership` (`BEFORE INSERT`) and `trg_return_lines_block_approved_mutation` (function `block_mutation_of_approved_return_line`, `BEFORE DELETE OR UPDATE`), both enabled — confirms the nested-UPDATE-visibility reasoning in the v232-R1 report concerns a real, live trigger/function pair with the exact names assumed.
- **On `stock_ledger`**: `trg_sync_stock_ledger_compat` (`BEFORE INSERT`) and `trg_stock_ledger_append_only` (function `reject_stock_ledger_mutation`, `BEFORE DELETE OR UPDATE`), both enabled — confirms append-only enforcement is real and live, not assumed.

No trigger name, timing, or binding differs from what every prior round's source-reading assumed.

## 6. `reviewed_by` and `::text` cast verification

**`reviewed_by`**: confirmed live on `requisitions`, `returns`, and `sales` (column present, `approved_by` absent on all three) — matches every reference to `NEW.reviewed_by` in `1796187000000`/`1796189000000`'s trigger bodies.

**`::text` cast — tested directly this round via pure, zero-side-effect `SELECT` expressions (no table touched):**

- `SELECT 'x' || gen_random_uuid();` (**no** cast) — **succeeded**, returning e.g. `x497a15e3-d817-4be4-93e4-e4b49da06481`.
- `SELECT 'x' || gen_random_uuid()::text;` (**with** cast, as the migration has it) — also succeeded, returning an equivalent, correctly-formed string.
- The full automatic-message expression (marker + `part_id::text` + sentence) executed successfully and produced exactly the expected message text.
- Postgres version on this instance: **PostgreSQL 18.6** (Windows build).

**Correction to the v232-R1 report's reasoning (flagged honestly, not silently fixed):** that report claimed `uuid → text` is only an *assignment* cast and that `||` "would fail to resolve to any operator at all" without an explicit cast. **This is empirically wrong on this Postgres instance.** Postgres defines dedicated `||(text, anynonarray)` / `||(anynonarray, text)` operator overloads specifically so text can be concatenated with non-text, non-array types — including `uuid` — without requiring an explicit cast; this is a special-cased operator, not the generic implicit-cast resolution the prior reasoning assumed. **No code change is required**: the explicit `::text` cast already present in `1796189000000` is unnecessary but harmless, and both forms produce identical, correct results. This closes out the single remaining open blocker from the v232-R1 report's §14.

## 7. Stock Ledger integrity findings

- `trg_stock_ledger_append_only` (rejects any `UPDATE`/`DELETE`) confirmed live and enabled — the append-only invariant every prior round's reasoning depended on is real.
- Current row count: **22**. No row-level content was read (counts only, per this round's own data-exposure restriction).
- The live, pre-v232 trigger function credits every approved return line unconditionally — consistent with the 22 existing rows and the 8 existing, all-`approved` returns (§10) having been produced under that exact behavior, with no gap between documented and actual historical behavior.

## 8. Automatic remark verification

- `return_lines.remark`/`condition` do not exist yet (§4) — the automatic-remark feature cannot be observed end-to-end on Live DB until `1796187000000` and `1796189000000` are both applied. Not testable this round for that reason, independent of any restriction.
- The expression-level pieces that previously could not be checked at all — the message-construction expression and the duplicate-prevention boolean logic — were verified directly via pure `SELECT`s (§6): `(remark IS NULL OR position(marker IN remark) = 0)` returned `true` for a null remark, `true` for a plain remark with no marker present, and `false` for a remark already containing the marker — exactly the append/append/skip behavior the trigger requires.
- **Still not verified** (requires the actual migrated trigger to fire on a real `UPDATE`, which this round could not do — see §14): the full statement-level integration of this logic inside the `FOR` loop, the conditional nested `UPDATE return_lines` actually executing and persisting, and its interaction with `block_mutation_of_approved_return_line` under a real trigger-within-trigger invocation.

## 9. Permission and role-assignment findings

- `core.modules` has **no** `damaged_items` row. `core.permissions` has **no** `damaged_items.manage` row. **No role currently has this permission** (query returned zero rows) — all consistent with migration 188 being pending and never having run.
- `requisitions.read` (used by `DamagedItemsController`'s GET routes) **already exists**.
- No permission was created or modified, and no role assignment was made or changed, by this round's inspection.

## 10. Existing data compatibility findings

Counts only, no row-level business data exposed:

- `inventory.return_lines`: **8** total rows.
- `inventory.returns`: **8** total, **all `status = 'approved'`** — no pending returns exist at the time of this inspection.
- `inventory.items`: **9** total, **1** with `is_active = false`.
- `inventory.stock_ledger`: **22** total rows.
- `inventory.damaged_items`: table does not exist yet — not applicable.
- Condition-based counts on `return_lines` (by condition, pre-existing `[AUTO-WITHHELD]` markers, damaged-without-remark) could not be run — the `condition`/`remark` columns do not exist yet, confirming (not merely assuming) there is no pre-existing data shape this migration set needs to reconcile with. Once `1796187000000` runs, its `DEFAULT 'good' NOT NULL` will backfill all 8 existing rows with `'good'` — which exactly matches how those 8 rows were actually historically treated (unconditionally credited), so this is not a behavioral retcon.
- **Noteworthy for migration-timing planning**: since all 8 existing returns are already `approved` (none `pending`), there is no backlog of in-flight approvals that would immediately exercise the new trigger logic (including the `good`-but-inactive withholding branch) the moment these migrations are applied. This is a point-in-time snapshot and should be re-confirmed immediately before actual execution, not relied on as a standing fact.

## 11. Exact pending migration sequence

```
1796186000000-InventoryDocumentFieldsV232
1796187000000-ReturnConditionAndDamagedItems
1796188000000-DamagedItemsPermission
1796189000000-AutomaticWithholdingRemark
```

All four pending; none already applied; this is also their required, dependency-correct order (187 depends on 186 having no conflicting column names — confirmed none — though not on 186's content; 188 is independent of 186/187's schema but logically follows the feature it gates; 189 requires 187's columns/function to exist first).

## 12. Production migration execution plan

**1. Preconditions:**
- Take a fresh `cirrus_db` backup/snapshot immediately before execution.
- Re-run §10's "no pending returns/requisitions/sales" check immediately before execution (this report's snapshot is already hours old by the time this is read).
- Schedule during a low-traffic window — `1796187000000`/`1796189000000` replace a live, currently-firing trigger function.

**2. Expected changes per migration:** as described in §2/§4–§7.

**3. Post-migration verification queries:**
- After 186: `SELECT column_name FROM information_schema.columns WHERE table_schema='inventory' AND table_name IN ('requisitions','returns','sales') AND column_name IN ('borrower_name','note','returner_name','actual_return_date','customer_phone','customer_tax_id','customer_address','payment_method');` — expect 10 rows.
- After 187: `SELECT column_name FROM information_schema.columns WHERE table_schema='inventory' AND table_name='return_lines' AND column_name IN ('condition','remark');` — expect 2 rows. `SELECT to_regclass('inventory.damaged_items'), to_regclass('inventory.damaged_item_status_history');` — expect both non-null.
- After 188: `SELECT code FROM core.permissions WHERE code='damaged_items.manage';` — expect 1 row. `SELECT count(*) FROM core.role_permissions rp JOIN core.permissions p ON p.id=rp.permission_id WHERE p.code='damaged_items.manage';` — expect **0** (confirms no accidental grant).
- After 189: `SELECT pg_get_functiondef('inventory.returns_on_status_change()'::regprocedure);` — expect the body to contain `v_auto_marker`/`AUTO-WITHHELD`.

**4. Trigger and Stock Ledger verification queries:** re-run this report's own §5/§7 queries (`function_definition_returns_on_status_change`, the three `triggers_on_*` queries) post-migration and diff against the exact definitions captured in this report — confirm only the function *body* changed, and no trigger's name/timing/`WHEN` clause moved.

**5. Permission verification queries:** as in step 3's "After 188" queries, plus re-confirm `role_grants_damaged_items_manage` stays empty until a separate, explicit grant decision is made.

**6. Rollback considerations:** revert in exact reverse order (`1796189000000` → `1796188000000` → `1796187000000` → `1796186000000`). `189.down()` restores `187`'s function; `187.down()` restores the function to **exactly** the live definition captured in §5 of this report (a concrete, byte-comparable rollback target, not an assumption); `188.down()` is a clean cascading `DELETE` with nothing to orphan (confirmed via this round's empty role-grants query); `186.down()` drops 10 nullable columns — **data-loss limitation**: any value entered into those columns between `up()` and a later `down()` is permanently lost. Acceptable only because they are new, currently-empty, optional fields.

**7. Actions requiring explicit approval before or around execution:**
- Executing this migration sequence itself (not performed this round, per scope).
- The still-outstanding Phase 2 design decision that a `good`-condition return against a deactivated part withholds its credit (flagged in the Phase 2 report, unchanged, not reopened this round).
- Any future decision to grant `damaged_items.manage` to a role.

## 13. Rollback considerations

See §12 step 6 — consolidated there rather than duplicated.

## 14. Risks, blockers, and unresolved questions

- **The full trigger body has never been executed end-to-end, anywhere, on any database, in this entire feature arc.** This round resolved the two previously-uncertain SQL-*expression*-level questions (the `::text` cast, and the duplicate-prevention boolean logic — §6/§8) via pure, zero-side-effect `SELECT`s, but a `SELECT` expression is not the same as a real `UPDATE` actually firing `trg_returns_on_status_change`: the `FOR` loop over return lines, the `RAISE EXCEPTION` policy branches, the real `INSERT`s into `stock_ledger`/`damaged_items`/`damaged_item_status_history`, and — most importantly — the conditional nested `UPDATE return_lines` actually executing and genuinely not being blocked by `block_mutation_of_approved_return_line` under a live trigger-within-trigger invocation, remain unverified by actual execution. This round's own restrictions (no migration execution, no scratch database, no Live DB writes) make this impossible to close out further without a scratch-database run — explicitly out of this round's scope, not attempted.
- **The Phase 2 `is_active`-blocks-a-good-credit design decision** remains exactly as flagged in the Phase 2 report — unchanged, not reopened, still awaiting explicit approval independent of migration execution.
- **No role has been granted `damaged_items.manage`** (confirmed empty this round, §9) — deliberately deferred, unchanged.
- **The Stock System frontend still does not send `condition`/`remark`** — unchanged, unstarted, out of this round's backend-only scope.
- **This report's data-compatibility snapshot (§10) is point-in-time** — re-confirm immediately before actual execution.

## 15. Confirmation

**All database operations performed this round were read-only.** Enforcement mechanism: `default_transaction_read_only=on` was passed as a Postgres **startup parameter** (`extra.options` in the `DataSource` config), applied by Postgres itself to every physical connection at connection-establishment time — not a runtime `SET` issued after connecting, which would only protect whichever single pooled connection happened to run it (a gap identified via `advisor()` consultation before this round's first connection attempt and fixed before any connection was made). The pool was additionally capped at a single connection (`extra.max: 1`). **The very first query run in each of this round's two connection sessions re-read `current_setting('default_transaction_read_only')` back and would have aborted immediately, before any other query ran, had it not confirmed `'on'`; both sessions confirmed `'on'`.**

No `INSERT`, `UPDATE`, `DELETE`, `ALTER`, `DROP`, `CREATE`, `TRUNCATE`, or any other data/schema-modifying statement was executed. No migration was run (`migration:run`/`migration:revert` were never invoked). No scratch database or other environment was created. No `.env` file content was read, printed, logged, or disclosed — only the existing env-var names already documented in `.env.example` were referenced, and credentials were passed directly from `process.env` into the `DataSource` constructor without ever being written to any output. No business/customer data was exposed — only structural findings and counts, per this round's own instruction. No historical migration was edited. No role assignment was made or changed. No Stock System frontend file was touched. No Git operation was performed.

Two temporary scratch inspection scripts (`scratch-v232-r2-live-db-inspect.ts`, `scratch-v232-r2-cast-check.ts`) were created inside `ems-backend/` only because `ts-node` resolves modules relative to a script's own location and the session's scratchpad directory is outside this repo's `node_modules` tree; both were deleted immediately after their respective runs completed and are not part of this diff.

---

## Final status: **NOT READY — BLOCKERS REMAIN**

Despite this round resolving the single most concrete previously-open correctness question (the `::text` cast — confirmed unnecessary but harmless, with the prior round's cast-resolution reasoning now corrected) and confirming zero schema drift, zero naming collisions, and exact migration-history/trigger-identity matches against the real Live DB, the core reason this cannot be called READY FOR LIVE MIGRATION stands: **the replaced trigger's actual execution — the loop, the policy branches, the real inserts, and specifically the nested `UPDATE return_lines` under live trigger-within-trigger visibility — has never been run anywhere, on any database, in this feature's entire history.** Pure expression-level `SELECT`s (this round) and unit tests against fake repositories (prior rounds) are not a substitute for that, and this round's own restrictions (no migration execution, no scratch database) made closing that specific gap impossible without exceeding scope. The recommended next step is a scratch-database run of the full four-migration sequence with the actual trigger exercised end-to-end (good/damaged/lost/good-but-inactive), which is explicitly outside this round's boundaries.
