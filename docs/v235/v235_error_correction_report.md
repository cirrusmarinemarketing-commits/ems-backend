# v235 — Phase 2: Error Correction Report

Date/time: 2026-12-04, 03:04 (Asia/Bangkok)

## Defect corrected

### Defect 1: `POST /inventory/low-stock-alerts/send` returned HTTP 201 instead of the documented 200

**Root cause**: NestJS's `@Post()` decorator defaults to HTTP 201 Created unless overridden with `@HttpCode(...)`. This default is correct for `POST /recipients` (which genuinely creates a resource), but `POST /send` is an action/command endpoint that returns a summary object (`{ totalRecipients, successfulDeliveries, failedDeliveries, reportGenerationStatus }`), not a newly created resource — 200 OK is the correct status, and is what `v235_api_documentation.md` already documented. No `@HttpCode` decorator had been added to this one handler.

This defect was invisible to every one of the 62 tests written in the original implementation round, because all of them call controller/service methods directly in TypeScript — none of them go through Nest's HTTP layer, where the default status code is actually assigned. It was found only because Phase 3's real-HTTP test (`low-stock-alerts-http.integration.spec.ts`) issues an actual `fetch()` request through the real, booted application and asserts on the real response status.

**Affected code**: `apps/ems-api/src/modules/inventory/low-stock-alerts/low-stock-alerts.controller.ts`, `sendManual()` method.

**Expected behavior**: `POST /inventory/low-stock-alerts/send` returns `200 OK` with the documented summary body.

**Correction made** (smallest safe change — one decorator, one import):
```diff
-import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
+import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
...
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.alerts.manage')
+  @HttpCode(200)
  @Post('send')
  sendManual() {
    return this.service.sendManual();
  }
```

**Regression test added**: `low-stock-alerts-http.integration.spec.ts`, test `'POST /inventory/low-stock-alerts/send: a manual send is reachable through the real pipeline and returns the documented summary shape'` — asserts `res.status === 200` through the real HTTP pipeline. Before the fix, this test failed with `actual: 201, expected: 200`; after the fix, it passes.

**Test run** (against `cirrus_scratch_v235p2`, independently verified not `cirrus_db` before use):
- Before fix: 14/15 passed in the HTTP spec (this one test failing with the exact 201-vs-200 mismatch above).
- After fix: 15/15 passed.

**Confirmed no unrelated behavior changed**: re-ran the complete v235 suite (77 tests across all 10 spec files) after the fix — 77/77 passed, identical to the pre-fix count on the other 76 tests. Re-ran the full `inventory` + `overview` regression (166 tests) — 165/166, the same single pre-existing, unrelated v231 fixture-filter fragility documented in the original implementation report (see Phase 4 below), with no new failure introduced anywhere else. TypeScript: 31 errors, identical to the documented baseline, before and after this change.

## Coverage improvement (not a defect correction)

During Phase 1, `sendManual()` with zero currently-low-stock items (exercising TypeORM's `In([])` with an empty array) was identified as a real code path with no prior dedicated regression test. Empirically confirmed safe (`In([])` returns `[]`, no throw) via a standalone check against the scratch database before adding coverage. A regression test for this path, and for the "attachment-generation-failure-prevents-automatic-delivery" path (the manual-send equivalent was already tested; the automatic-scheduler equivalent was not), were added to `low-stock-alerts-delivery.integration.spec.ts` in the prior round's own post-advisor-review pass and are re-confirmed still passing this round. No further test gap requiring correction was found.

## Defects NOT corrected (explicitly out of scope, per Phase 1's own findings)

1. **`settings.timezone` has no effect on `next_run_at` arithmetic.** Not a confirmed defect — the written field specification does not disambiguate "rolling duration interval" (what is implemented, and is timezone-invariant by construction) from "reset at a fixed local time of day" (which would require using this field and was never implemented either way). Changing this would be a business-rule decision, not a correction of a confirmed defect, and is explicitly outside this phase's authority ("If a defect requires a change outside the approved v235 scope, document it and do not make that change").
2. **Advancing `next_run_at` before delivery can delay (not lose) a notification by up to one interval on transient failure.** Analyzed in Phase 1 as a deliberate, reasonable tradeoff against the alternative (an uncontrolled retry-storm on a persistently-failing run). Not a confirmed defect; not changed.
3. **`ON DELETE CASCADE` on `low_stock_alert_logs.item_id`** — a design tradeoff (audit-trail completeness vs. orphan cleanup), not a confirmed defect, and changing FK behavior on an already-reviewed table is outside this phase's "smallest safe correction" principle for a non-defect.
4. **The pre-existing, unrelated v231 test-isolation fragility** (`items-activation-reorder-point.integration.spec.ts`'s fixture-exclusion filter not anticipating this feature's differently-prefixed test fixtures on a shared scratch database) — explicitly a pre-existing, unrelated test file; this task's own rules forbid "fix[ing] unrelated pre-existing test failures."

## Files changed this phase

- `apps/ems-api/src/modules/inventory/low-stock-alerts/low-stock-alerts.controller.ts` (the one `@HttpCode(200)` addition).

No other file was modified during Phase 2. No migration was changed. No database (scratch or live) schema was altered.

## Remaining confirmed defects

None. The one confirmed defect from Phase 1 has been corrected and regression-tested.
