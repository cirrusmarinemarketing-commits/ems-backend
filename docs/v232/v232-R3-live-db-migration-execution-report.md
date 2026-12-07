# v232-R3 — Live DB Migration Execution Report

## 1. Version and revision

- **Version:** v232
- **Revision:** v232-R3
- **Parent version:** v232 (Phase 1 + re-audit + Phase 2 + R1 + R2)
- **Date:** 2026-12-05
- **This report:** `ems-backend/docs/v232/v232-R3-live-db-migration-execution-report.md` — new file. No prior v232 report was modified.

**Authorization note:** `claude_prompt.txt` asserted the user had already authorized execution and that backup `v54` existed, but this round's own task instructions directly conflict with `CLAUDE.md`'s standing rule "Never write to the live cirrus_db," which carries no exception. Per that same file's own meta-rule ("report the conflict" rather than resolve it unilaterally), execution was paused and the user was asked directly, in this conversation, before anything was touched. The user explicitly confirmed: "Yes, execute — I authorize this specific write, backup v54 exists." Execution proceeded only after that real-time confirmation.

## 2. Target database confirmation

Confirmed via the project's real, established production `AppDataSource` (`apps/ems-api/src/database/data-source.ts`) — not a reconstructed connection:

```
current_database() = cirrus_db
current_user       = postgres
server address     = ::1  (local)
```

This matches the task's named target exactly.

## 3. Backup confirmation

Per this round's explicit instruction, **no backup verification or new backup was performed or checked.** The existing backup `v54` was used as the user's own stated backup, taken as given per their explicit confirmation in §1 — not independently inspected or verified by this round.

## 4. Pre-execution migration history

Checked via `npm run migration:show` (read-only, using the real production connection) immediately before execution:

- **71 migrations applied**, most recent: `LowStockAlertsModule1796185000000`.
- **Exactly four pending**, in order: `InventoryDocumentFieldsV2321796186000000`, `ReturnConditionAndDamagedItems1796187000000`, `DamagedItemsPermission1796188000000`, `AutomaticWithholdingRemark1796189000000`.
- Row/file-count cross-check: the migrations directory contains exactly 75 numbered files; 71 applied + 4 pending accounts for all of them — nothing else pending, nothing missing.
- The four approved migration source files were re-read fresh and hashed immediately before execution (SHA-256 recorded) and found textually identical to the versions reviewed in the v232-R2 round.

**Precision note on what this did and did not establish:** checks #4/#5 of the task's Part 1 ("sequence still matches v232-R2," "no unexpected schema change has appeared since v232-R2") were satisfied here by comparing the **migration-history table** against the v232-R2 snapshot (same 71 rows, same last-applied migration) — not by re-running a full column/constraint/enum/trigger-definition diff against the exact schema state v232-R2 captured. A matching migration-history table does not, by itself, rule out some unrelated manual schema change made outside TypeORM between R2 and R3. In this case §7's post-migration verification retroactively confirms the final state matches exactly what these four migrations alone would produce — but that confirmation came **after** execution, not as an independent pre-execution gate beyond the migration-history comparison.

No discrepancy of any kind was found. Execution proceeded.

## 5. Exact migrations executed and their order

Executed via the repository's own TypeORM CLI (`npm run migration:run`, using `apps/ems-api/src/database/data-source.ts`'s established production configuration) — not a custom script, not manually reproduced SQL:

1. `InventoryDocumentFieldsV2321796186000000`
2. `ReturnConditionAndDamagedItems1796187000000`
3. `DamagedItemsPermission1796188000000`
4. `AutomaticWithholdingRemark1796189000000`

All four ran in a single invocation, in this exact order, inside one transaction ending in `COMMIT`.

## 6. Execution result for each migration

All four completed successfully with no errors. Confirmed by:
- The command's own output ending in `COMMIT` with no exception thrown.
- A post-execution `npm run migration:show` showing all four as `[X]` applied, at positions 72–75, in order, each recorded exactly once — no duplicate, no gap.

No migration failed. The "if any migration fails, stop and do not roll back automatically" branch of this round's instructions was never triggered.

## 7. Post-migration schema verification

All checks below were read-only (same `default_transaction_read_only=on` startup-parameter enforcement used in v232-R2, independently re-confirmed at the start of this verification session).

**Document fields (Part 3.B):** all 10 columns now exist exactly as specified — `requisitions.borrower_name`/`note`; `returns.returner_name`/`actual_return_date`(`date`)/`note`; `sales.customer_phone`/`customer_tax_id`/`customer_address`/`payment_method`/`note` — all nullable `text` (except `actual_return_date`, `date`), matching the migration source.

**Return condition (Part 3.C):** `return_lines.condition` — `inventory.return_line_condition`, `NOT NULL`, default `'good'::inventory.return_line_condition`. `return_lines.remark` — nullable `text`. Enum values confirmed in order: `good`, `damaged`, `lost`. CHECK constraint `return_lines_damaged_requires_remark` confirmed present with definition `CHECK (((condition <> 'damaged'::inventory.return_line_condition) OR ((remark IS NOT NULL) AND (length(btrim(remark)) > 0))))`. **All 8 pre-existing return-line records remain readable** and were backfilled to `condition = 'good'` — consistent with how those rows were actually, historically treated (unconditionally credited) before this migration existed; zero rows ended up `damaged`/`lost`, so the CHECK constraint had nothing retroactive to violate.

**Damaged item tables (Part 3.D):** `inventory.damaged_items` — all 9 expected columns present (`id`, `return_line_id`, `part_id`, `lot_id`, `quantity`, `remark`, `status`, `created_at`, `created_by`), correct types/nullability/defaults. `inventory.damaged_item_status_history` — all 6 expected columns present. Constraints confirmed: PK on both tables, `UNIQUE(return_line_id)` on `damaged_items`, `CHECK (quantity > 0)`, FKs `return_line_id → return_lines(id) ON DELETE RESTRICT`, `part_id → items(id) ON DELETE RESTRICT`, `lot_id → lots(id) ON DELETE RESTRICT`, `created_by`/`changed_by → core.users(id)`, `damaged_item_id → damaged_items(id) ON DELETE CASCADE`. Indexes confirmed: `idx_inventory_damaged_items_part_id`, `idx_inventory_damaged_items_status`, `idx_inventory_damaged_item_status_history_item_id`, plus both primary-key/unique indexes. `damaged_item_status` enum confirmed: `damaged`, `good`, `deactivated`. All exactly matches `1796187000000`'s source.

## 8. Trigger verification

`inventory.returns_on_status_change()`'s live definition was pulled via `pg_get_functiondef()` and compared directly against `1796189000000`'s `up()` source. **The two are textually identical**, including the full comment block explaining the `::text` cast and the automatic-remark logic — confirming the exact intended function body is now live, not some other version.

`trg_returns_on_status_change`'s binding is unchanged: `BEFORE UPDATE ON inventory.returns FOR EACH ROW WHEN ((new.status IS DISTINCT FROM old.status))`, enabled — only the function *body* changed via `CREATE OR REPLACE`, the trigger object itself was never touched, exactly as every migration in this set intended.

Specific items from the task's own attention list, all confirmed present in the live body: `NEW.reviewed_by` references (not `approved_by`); the `v_line.part_id::text` cast; the `good`/active → `stock_ledger` credit branch; the `good`/inactive → automatic-remark branch; the `damaged` → `damaged_items` quarantine branch; the `lost` → no-op branch; the duplicate-credit guard (the trigger's own `WHEN` clause, unchanged).

## 9. Stock Ledger structural verification

`trg_stock_ledger_append_only` and `trg_sync_stock_ledger_compat` both confirmed still present and enabled, unchanged by this migration set. **`inventory.stock_ledger`'s row count is unchanged at 22**, identical to the count recorded in the v232-R2 round — this is a clean, checkable signal that the migration run itself posted **zero** business-data rows: everything that happened was DDL (new columns/tables/types/constraints) and a function-body replacement, with no side-effect writes to ledger data.

## 10. Permission verification and confirmation that no roles were assigned

`core.permissions` now contains `damaged_items.manage` (`action: update`, `domain: field`, description `"Manage — Damaged Inventory"`) — matches `1796188000000`'s source exactly. **`core.role_permissions` was queried for any grant of this permission to any role: zero rows returned.** No role was assigned this permission by this migration set, and none was assigned by this round's own actions either.

## 11. Existing data compatibility results

Counts only, read-only, no row-level business content beyond three sample return-line reads (ids + condition/remark-presence only):

| Table | Count |
|---|---|
| `inventory.requisitions` | 17 |
| `inventory.returns` | 8 |
| `inventory.return_lines` | 8 |
| `inventory.sales` | 1 |
| `inventory.items` | 9 (1 `is_active = false`) |
| `inventory.damaged_items` | 0 |

All pre-existing rows remain intact and readable. A 3-row sample read from `return_lines` confirmed `condition = 'good'`, `remark` absent — exactly the expected backfilled state for rows that existed before this feature did.

## 12. Safe API verification results

No server process was started, stopped, or restarted — per the standing rule never to touch the user's running `:3000`/`:4500` processes, only an already-running process was queried.

- **Health check**: `GET /api/v1/ems/health` → `{"status":"ok","database":"connected","dbTime":"2026-12-05T06:29:07.822Z","tableCount":110}`. Confirms the already-running application's own connection pool is healthy and reading the post-migration database correctly, without needing a restart.
- **Route-existence / auth-gating check (unauthenticated)**: `GET /api/v1/ems/inventory/damaged-items` → `401` (not `404`, not `500`) — confirms the `DamagedItemsController` route is registered in the running application and is correctly gated behind authentication, without revealing any data.
- **Authenticated GET checks**: **NOT TESTED.** No JWT/session credential was available in this session to exercise an authenticated GET against `damaged-items` or other inventory resources, and this round's own boundaries do not authorize creating one. Per the task's own instruction ("if authenticated API access is unavailable, mark the relevant checks NOT TESTED"), this is reported as not tested rather than assumed.

## 13. NOT TESTED items

- **Authenticated GET round-trips** (§12).
- **The replaced trigger's actual runtime execution against a real approval.** This round's own boundaries explicitly forbid approving/rejecting real returns, changing damaged-item statuses on real records, or inserting synthetic stock-ledger rows — so the `good`/active, `good`/inactive (automatic remark), `damaged` (quarantine), and `lost` branches have still never fired against real data, even now that the code is live. Schema/structural correctness is confirmed (§7–§10); functional/business-logic correctness under a real trigger invocation is not.
- The pre-existing concurrent-approval `reviewed_by`-attribution race (flagged in the v232-R1 report) — still only reasoned about, never reproduced.
- Stock System frontend integration — still unmodified, out of scope.

## 14. Any errors or remaining risks

**No errors occurred during migration execution.** All four migrations applied cleanly on the first attempt; no `down()` was ever invoked.

**Remaining risk, stated prominently per this task's own closing instruction — "do not claim workflow runtime behavior is fully verified merely because the migrations and schema checks succeeded":** everything confirmed in this report is **structural** — the schema, constraints, enums, indexes, FKs, trigger binding, and the trigger *function body's text* all match the approved migrations exactly. **None of it confirms the function's runtime *behavior*** under a real approval. The one existing `is_active = false` item in Live DB means the very next time a `good`-condition return is approved against that specific part through the real application flow, it will be the **first real-world exercise** of the new withholding-plus-automatic-remark code path in production — worth flagging to whoever owns that part/workflow next.

Other known, unchanged risks carried forward: `damaged_items.manage` remains ungranted to any role (deliberate); the Stock System frontend still cannot send `condition`/`remark` so end-users cannot yet trigger the `damaged`/`lost` paths through the UI (the `good`-condition default path is unaffected, since it is what every return already did before this feature existed).

## 15. Exact files created or modified

**Created:**
- `ems-backend/docs/v232/v232-R3-live-db-migration-execution-report.md` (this report).

**Modified:** none of the four approved migration files, or any other source file.

**Temporary, created and deleted within this round (not part of any diff):**
- `ems-backend/scratch-v232-r3-identity-check.ts` (Part 1 database-identity check).
- `ems-backend/scratch-v232-r3-post-verify.ts` (Part 3 post-migration verification).

**Database objects created by the four approved migrations themselves** (not a separate "file" change, listed here for completeness per §7–§10): 10 new nullable columns across `requisitions`/`returns`/`sales`; `return_lines.condition`/`remark` + 1 CHECK constraint; `inventory.damaged_items`/`damaged_item_status_history` tables with their constraints/indexes; 2 new enum types; 1 replaced function body (`inventory.returns_on_status_change()`); 1 new `core.modules` row; 1 new `core.permissions` row.

## 16. Explicit confirmation of all database operations performed during this round

- **Writes performed:** exactly the four approved migrations' `up()` bodies, executed exactly once each, in order, via `npm run migration:run`, committed in a single transaction. No other `INSERT`/`UPDATE`/`DELETE`/`ALTER`/`DROP`/`CREATE`/`TRUNCATE` statement was executed by this round, anywhere.
- **All verification queries** (pre- and post-execution) were `SELECT`-only, run under the same Postgres-startup-parameter read-only enforcement (`default_transaction_read_only=on`, pool capped at 1) used in the v232-R2 round, independently re-confirmed at the start of each verification session this round.
- **No backup was created or checked** (per explicit instruction — backup `v54` was taken as given).
- **No role was assigned or changed.**
- **No `.env` file was read, printed, or disclosed** — only the same previously-documented env-var names were referenced; credentials passed directly from `process.env` into connection configs without ever being written to output.
- **No Stock System frontend file was touched.**
- **No Git operation was performed.**
- **No server process was started, stopped, or restarted** — Part 4's checks queried an already-running process only.
- **No historical migration was edited.** No migration source file was modified during or after execution.

---

## Final status: **ALL FOUR MIGRATIONS APPLIED AND VERIFIED**

"Verified" here means **structural/schema verification** (§7–§10): migration history, columns, constraints, enums, indexes, foreign keys, trigger binding, trigger function body text, and permission existence all confirmed to match the approved migration source exactly, with zero errors during execution and zero unintended data writes (§9's unchanged `stock_ledger` count). Per the task's own explicit instruction, this status does **not** claim the new trigger logic's runtime *behavior* has been verified — the `good`/active, `good`/inactive (automatic remark), `damaged`, and `lost` branches have still never executed against a real approval anywhere (§13/§14). That remains the one meaningful gap between "migrated successfully" and "proven correct in production use," and it will only close the first time a real approval exercises each branch.
