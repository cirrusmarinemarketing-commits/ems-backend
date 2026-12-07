# v235-R5 — TypeORM Migration CLI Isolation Fix

## Scope

Fix the HIGH-severity hazard reproduced in `v235-R3_timezone_migration_readiness_report.md`: the TypeORM CLI's migrations glob in `data-source.ts` also matched the two `*.integration.spec.ts` files colocated in `apps/ems-api/src/database/migrations/`, causing `npm run migration:run`/`migration:revert` to auto-execute their `node:test` suites as an import side effect — one of which re-created this feature's schema objects directly via SQL immediately after a legitimate `migration:revert`, leaving `schema_migrations` and the physical schema disagreeing.

Only `data-source.ts` was modified, plus this report. No unrelated test file was moved. No unrelated module was restructured. No migration file was created or modified. No Git operation was performed.

## Exact files inspected

- `apps/ems-api/src/database/data-source.ts` (the TypeORM CLI's own `DataSource` configuration — the exact source of the hazard)
- `package.json` (`migration:run`, `migration:revert`, `migration:show`, `migration:generate`, `migration:create` scripts — confirmed all five route through the same `data-source.ts`, so a single fix covers all of them)
- `apps/ems-api/src/database/migrations/` — full directory listing, to confirm every real migration filename is digit-prefixed (`<unix-ms-timestamp>-Name.ts`) and that the two spec files are the only exceptions
- `tsconfig.json` (`outDir`, `exclude`) and the `dist/` directory — to determine whether a hypothetical compiled-JavaScript execution mode is also affected (see "Compiled-JS applicability" below)
- `docs/v235/v235-R3_timezone_migration_readiness_report.md` (read first, per this task's own instruction, to confirm the exact reproduction this fix addresses)

## Exact files created or modified

**Modified:** `apps/ems-api/src/database/data-source.ts` — one line changed (the `migrations` glob pattern), plus an explanatory comment.

**Created:** `docs/v235/v235-R5_migration_cli_isolation_report.md` (this file).

No other file was created, modified, or deleted.

## Changes implemented

```diff
- migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
+ migrations: [join(__dirname, 'migrations', '[0-9]*.{ts,js}')],
```

**Why a positive digit-prefix match, not a `*.spec.ts` exclusion**: every real migration file in this project is named `<unix-ms-timestamp>-DescriptiveName.ts` — confirmed by listing the entire `migrations/` directory, every single real migration filename begins with a digit. The two problem files (`low-stock-alerts-module.integration.spec.ts`, `inventory-item-activation-reorder-point-rollback.integration.spec.ts`) begin with a letter, as would any `*.spec.ts`/`*.spec.js`/`*.test.ts` file or other non-migration artifact anyone places in this directory in the future. A `[0-9]*` character-class glob is a basic, universally-supported glob feature (no extglob/negation-pattern engine-specific behavior to depend on), so this single pattern:
- correctly **includes** every one of the 71 real, already-applied migrations plus the one pending migration (`1796185000000`) — confirmed empirically (see "Tests executed" below, step 3/9: TypeORM reported "71 migrations are already loaded in the database" and then "LowStockAlertsModule1796185000000 is the last executed migration" on the revert, exactly as expected, both times `migration:run` was invoked);
- correctly **excludes** both existing spec files;
- correctly excludes, by construction, any future non-digit-prefixed file placed in this directory — the task's instruction to "explicitly exclude `*.spec.ts`, `*.spec.js`, test files, other non-migration artifacts" is satisfied as a consequence of matching only real migration filenames, rather than by enumerating every possible non-migration name pattern one at a time.

**Compiled-JS applicability**: `tsconfig.json`'s own `exclude` list is only `["node_modules", "dist"]` — it does not exclude `*.spec.ts` from compilation. `package.json` has no `build` script today, and the existing `dist/` directory is stale (its newest migration file predates several migrations already in `schema_migrations`, including ones from well before this round), so whether a from-scratch `tsc` build would also emit compiled `.spec.js` files into `dist/.../migrations/` could not be empirically confirmed this round without running an out-of-scope full project build. This does not weaken the fix: the chosen pattern, `[0-9]*.{ts,js}`, depends only on filename shape, which `tsc` compilation preserves verbatim (a `.ts` file's base name is unchanged, only the extension changes) — so the same glob correctly excludes a hypothetical compiled `inventory-item-activation-reorder-point-rollback.integration.spec.js` exactly as it excludes the `.ts` source today, regardless of whether `tsc` would have emitted it in the first place. This is noted as a documented-but-not-independently-run check, not a limitation of the fix itself.

**Scope discipline**: no test file was moved out of `migrations/`, and no other module was touched, per this task's explicit "do not move unrelated test files or restructure unrelated modules unless strictly necessary" — the glob-pattern change alone is sufficient and was confirmed sufficient by direct reproduction of the full before/after sequence (below).

## Required Scratch DB reproduction — full sequence, as specified

Database used: `cirrus_scratch_v235r5`, created fresh for this phase. Identity independently verified via `SELECT current_database()` before every single connection in the sequence below — never `cirrus_db`. Dropped at the end of this phase.

**Schema source**: re-checked for a dump newer than `database/schema_dump_53(with_data)_backup.sql` immediately before reuse (per this task's own established practice) — none found; it remains the newest schema dump present in `database/`.

| Step | Action | Result |
|---|---|---|
| 1 | Restore fresh scratch DB from `schema_dump_53(with_data)_backup.sql` | `psql` exit 0, no errors |
| 2 | Verify v235 migration not already applied | `schema_migrations`'s newest row was `1796184000000`; zero `low_stock_alert%` tables present — confirmed by direct query |
| 3 | `npm run migration:run` | Exit 0. Output contained **only** TypeORM's own CLI log lines (`query: ...`, `Migration ... has been executed successfully`) — **zero** `✔`/`✖`/`ℹ tests` TAP-style lines, confirming no spec file was imported/auto-executed |
| 4 | Verify all four tables, constraints, indexes, seed data | All 4 tables present; seed row exactly `is_enabled=false, interval_value=1, interval_unit='day', timezone='Asia/Bangkok'`; permission row present (`action='update'`, `domain='shared'`) with **zero** `core.role_permissions` grants; all 11 indexes present including both the case-insensitive-email unique index and the partial unique duplicate-prevention index; all 3 FKs present with the correct `ON DELETE` behavior (`CASCADE` on both `item_id` FKs, `SET NULL` on `updated_by`) — all independently confirmed via direct SQL, not inferred from the CLI's own success message |
| 5 | `npm run migration:revert` | Exit 0. Output was **pure TypeORM CLI log** (`71 migrations are already loaded...`, `LowStockAlertsModule1796185000000 is the last executed migration... Now reverting it...`, the real `DELETE`/`DROP TABLE` statements, `Migration ... has been reverted successfully`) — **zero** TAP-style test output anywhere in the log. This is the direct, positive confirmation that the fix works: the exact same command that previously triggered two colocated `node:test` suites now does not. |
| 6 | Verify all v235 objects actually removed | All 4 tables: **0 rows** (gone). `core.modules`/`core.permissions` rows for this feature: **0 rows each** (gone, via the module's `ON DELETE CASCADE`) |
| 7 | Verify migration history correctly records the reverted state | `schema_migrations`'s newest row is again `1796184000000`; `1796185000000` is **absent** — tracking table and physical schema now agree (this is the exact inconsistency R3 found; it is gone) |
| 8 | Verify no test file executed as a side effect of the CLI | Confirmed directly from the step-5 log: no `✔`/`✖`/`ℹ tests`/`ℹ pass` line appears anywhere in the `migration:revert` output |
| 9 | `npm run migration:run` again | Exit 0 — **this is the exact command that previously failed** with `QueryFailedError: relation "low_stock_alert_recipients" already exists` (`42P07`) in R3. It now succeeds cleanly. |
| 10 | Verify the migration applies cleanly again | Confirmed by the exit code and the CLI's own `Migration ... has been executed successfully` / `COMMIT` lines |
| 11 | Verify resulting schema and migration history | All 4 tables present again; `schema_migrations`'s newest row is `1796185000000` again; `core.role_permissions` grant count for this permission still `0` — all independently re-confirmed via direct SQL |

No step required improvising a risky database operation, and no step was blocked — the full specified sequence completed successfully against the scratch database only.

## Tests executed and results

- The full 11-step scratch-DB sequence above (the required reproduction for this phase).
- `npx tsc --noEmit -p tsconfig.json`: **31 total errors, 0 in `data-source.ts`**, identical to the previously-documented baseline.
- No `node:test` suite needed to be added for this phase — the defect was a CLI/tooling behavior, not application logic, and the scratch-DB sequence above is itself the direct, evidence-based test of the fix (exactly mirroring how the original defect was discovered and reproduced in R3).

## Confirmed defects and corrections

| Defect | Correction |
|---|---|
| `data-source.ts`'s migrations glob (`'*.{ts,js}'`) matched colocated `*.spec.ts` files, causing `migration:run`/`migration:revert` to auto-execute their `node:test` suites as an import side effect, which could leave `schema_migrations` and the physical schema disagreeing after a revert (R3 HIGH finding, fully reproduced above under "Step 5" of the *before* state in R3's own report) | Changed the glob to `'[0-9]*.{ts,js}'`, matching only real, digit-prefixed migration filenames. Re-ran the full before-broken sequence (run → revert → run again) end-to-end: the previously-reproduced `42P07` failure at the final `migration:run` no longer occurs, and the previously-observed TAP-style test output during `migration:revert` no longer appears |

No other defect was found or corrected in this phase.

## Remaining limitations

- The two colocated spec files (`low-stock-alerts-module.integration.spec.ts`, `inventory-item-activation-reorder-point-rollback.integration.spec.ts`) still physically live inside `apps/ems-api/src/database/migrations/`. They are no longer picked up by the TypeORM CLI's migrations glob, but a human unfamiliar with this fix could still be confused about why test files live in a "migrations" directory. Moving them elsewhere was explicitly out of scope for this phase ("do not move unrelated test files... unless strictly necessary") — the glob fix alone was sufficient and was proven sufficient by direct reproduction, so moving them was judged unnecessary.
- Whether a from-scratch `tsc` build (no `build` npm script currently exists in this project) would itself compile `*.spec.ts` files into `dist/` was not empirically tested this round (see "Compiled-JS applicability" above) — the fix's correctness in that hypothetical does not depend on the answer, but the answer itself was not independently run down, to avoid expanding scope into an unrelated build-tooling investigation.
- This fix addresses the TypeORM CLI's own migration-discovery glob only. It does not change `app.module.ts`'s `entities` glob (`*.entity.{ts,js}`), which was already safe (no entity-named spec file exists anywhere in this codebase, confirmed by this round's directory inspection) and was not touched, per scope.

## Live DB safety confirmation

`cirrus_db` (the Live DB) was never connected to, queried, migrated, or modified at any point during this phase. Every step of the required reproduction sequence (restore, run, verify, revert, verify, run again, verify) was executed exclusively against the disposable scratch database `cirrus_scratch_v235r5`, whose identity was independently verified via `SELECT current_database()` before every connection, and which was dropped at the end of this phase. No `.env` file was modified. No dependency was installed. No Git operation was performed.

## Final classification: **PASS**

The confirmed HIGH-severity hazard from R3 was fixed with a single, minimal, filename-pattern-based change. The full required reproduction sequence — restore, confirm-not-applied, run, verify, revert, verify-removed, verify-history, verify-no-side-effect, run-again, verify-clean, verify-final — was executed completely and successfully against a disposable scratch database restored from the newest available schema evidence, with no step blocked and no risky operation improvised. R6 may now begin.
