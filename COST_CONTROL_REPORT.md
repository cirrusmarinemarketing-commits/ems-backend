## 2026-12-25 08:44:22 (Asia/Bangkok, UTC+7)

# Correction: timestamp of the report below

The heading `## 2026-12-24 09:05:56 (Asia/Bangkok, UTC+7)` is wrong. It was read with `TZ=Asia/Bangkok date` in Git Bash, which does not know that zone name and printed UTC. The real Bangkok time of that report is 2026-12-24 16:05:56 (UTC+7). The original report is left unchanged.

## 2026-12-24 09:05:56 (Asia/Bangkok, UTC+7)

# Cost Control — Phase 1 report (schema + GET + calculator)

## Scope done
Work Order (Job Code) based Cost Control. Phase 1 only: new tables, location master seed, permissions, a read-only GET that assembles live data (or returns the saved record), and the calculator. NOT done yet: Sync, PUT/PATCH/DELETE, workflow submit/approve/reopen, master-table API.

## Every change made (complete list)
1. NEW `apps/ems-api/src/database/migrations/1796216000000-CostControl.ts` (not run on any real DB)
   - Tables in schema `operations`: `cost_control_locations` (13 seeded rows + aliases "Ao Po", "Premiere"), `cost_controls` (1 per work order, status draft/submitted/approved), `cost_control_technicians` (Global hourly rate + is_overridden), `cost_control_labor_entries`, `cost_control_days`, `cost_control_vehicles`, `cost_control_vehicle_technicians`, `cost_control_part_items` (3 sources, is_excluded / is_user_edited / is_user_added, unique per (cost control, source, source_ref_id)).
   - RBAC: module `cost_control`; codes `cost_control.read` (action read), `.write` (update), `.approve` (approve), `.settings` (create). Distinct actions are used only because core.permissions has UNIQUE(module_id, action); no enum value was added. Grants: Owner/Admin/Manager all four; Accountant read only.
   - down() deletes role grants, permissions, module, then drops the 8 tables.
2. NEW `apps/ems-api/src/modules/cost-control/cost-control-calculator.ts` — pure calculator, integer satang, rounds to 2 decimals each step.
3. NEW `apps/ems-api/src/modules/cost-control/cost-control-calculator.spec.ts` — 4 tests (node:test).
4. NEW `apps/ems-api/src/modules/cost-control/cost-control.service.ts` — `get(workOrderId)`; read-only, writes nothing.
5. NEW `apps/ems-api/src/modules/cost-control/cost-control.controller.ts` — `GET /cost-control/work-orders/:workOrderId` guarded by JwtAuthGuard + PermissionGuard `cost_control.read`.
6. NEW `apps/ems-api/src/modules/cost-control/cost-control.module.ts`.
7. EDITED `apps/ems-api/src/app.module.ts` — added 1 import line and 1 entry `CostControlModule` after `SalesModule` (2 lines added, nothing else touched).
8. NEW this report file `COST_CONTROL_REPORT.md`.
Also: a scratch test script was written to the session scratchpad folder (outside the repo). No other repo file was changed. No git init/commit was done.

## Behaviour decisions (my assumptions — please confirm or correct)
- Hours: `technician_reports.hours_worked` first; a closed `hr.work_sessions` row is used only if that technician has no report that day AND no report points at that session (`work_session_id`). Date = Asia/Bangkok date.
- Hourly rate: report `labor_rate`, else `core.employees.hourly_cost_rate`, else 0 with a warning.
- Quotation items: all lines of quotations linked in `operations.work_order_quotations`, counted once (never inside a day). Non-THB quotations are SKIPPED with a warning (no FX-rate source exists in the DB).
- Requisition/consumables source = `operations.job_parts` (status not planned/cancelled, quantity_used > 0). `inventory.requisition_lines` are NOT pulled (they have only one price, `unit_price_snapshot`, and I could not confirm they don't duplicate job_parts).
- External purchases: all non-draft/cancelled POs of the work order's PROJECT (POs link to project, not work order); THB only; default sell price = PO unit price (no markup source exists) — user is expected to edit. A warning is returned.
- Per-day parts = requisition/external items dated that day; undated items and quotation items only appear in the totals.
- totalInternalCost = Σ qty×unitCost of parts + labor cost + travel cost (labor travel + fuel), all without VAT.
- Grand total VAT is computed on the totals (rounded once); the sum of per-day totals can differ by a few satang from the grand total because of per-day rounding.
- Location: `projects.port_name` matched case-insensitively against master name/aliases; no match → warning, no default.

## Verified (I ran it)
- `npx tsc --noEmit -p tsconfig.json`: no output (no errors).
- Calculator unit tests: 4/4 pass (expected values hand-computed from the spec formulas).
- Scratch DB `cc_scratch_<timestamp>` created from `schema_dump_70(with_data).sql` (COPY data removed), seeded with small test data, then dropped (confirmed in output). On it: migration up() OK; 13 locations seeded; 4 permissions created with the actions above; service GET assembled path matched hand-computed numbers (report not double counted with its session, session fallback used, alias "ao po" resolved to "Ao Po Grand Marina", USD quotation skipped with warning, job_parts and PO included); saved path (rows inserted by hand) matched hand-computed numbers incl. Global rate override, far-vehicle travel, is_excluded item ignored; down() then up() again OK.
- `cirrus_db` was not written to.

## NOT verified
- Role grants: the scratch DB had no usable roles (creating roles failed on a department rule), so the INSERT into `core.role_permissions` ran but granted nothing; role names 'Owner','Admin','Manager','Accountant' vs real data not checked.
- The HTTP route, JwtAuthGuard/PermissionGuard and Nest module wiring were not booted or called over HTTP (only type-checked and the service was called directly).
- Migration was not run against `cirrus_db` (per rules) nor through `npm run migration:run`.
- Real data behaviour (the dump's table contents were stripped in the scratch DB).
- Frontend contract/JSON field names have not been agreed with the web side.

## Problems noticed but NOT fixed
- `CirrusProj/CLAUDE.md` describes the unrelated thread-stream library (conflicts with this repo); the Standing rules in it were followed.
- `tsc` project config needs `rootDir` for ts-node single-file test runs (I passed TS_NODE_COMPILER_OPTIONS); no change made.

## Open questions for the owner
1. Non-THB quotations/POs: which exchange rate to use (quotation line `exchange_rate`? a rate table?).
2. Should requisition lines (`inventory.requisitions`) be pulled in addition to job_parts?
3. PO default sell price (currently = cost) and PO scoping (project vs work order).
4. Next phase: Sync, edit APIs, workflow, master API.
