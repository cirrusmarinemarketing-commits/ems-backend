# v232 Phase 1 — Backend Implementation Report

## Note on report location

No `ems-backend/docs/v232/` directory existed before this round. It was created to hold this report, matching this task's own preferred path. This follows the existing documentation convention already established by `ems-backend/docs/v235/` (one version-numbered subdirectory per feature round) — it is not a new or unrelated directory structure, only the next version number in the pattern that already exists.

## 1. Implementation summary

All 10 fields identified as missing by the v232 Current Inventory Field Compatibility Re-Audit (`stock-system/docs/v232-current-inventory-field-reaudit.md`) were implemented in EMS's backend this round:

- **Requisitions** (`inventory.requisitions`): `borrower_name` / `borrowerName`, `note` / `note`.
- **Returns** (`inventory.returns`): `returner_name` / `returnerName`, `actual_return_date` / `actualReturnDate`, `note` / `note`.
- **Sales** (`inventory.sales`): `customer_phone` / `customerPhone`, `customer_tax_id` / `customerTaxId`, `customer_address` / `customerAddress`, `payment_method` / `paymentMethod`, `note` / `note`.

Each field was added to the relevant Create DTO (optional, validated), TypeORM entity (nullable column), and persisted unconditionally in the corresponding service's create method (`?? null` when omitted, preserving existing behavior for every caller that does not send it). Because each module's `findAll()`/`findOne()` already return the entity object directly (plus `attachUserNames()`-resolved `*ByName` fields), every new column is automatically included in GET responses with no additional service code required — the same pattern this project already used for `expectedReturnDate`.

`requested_by` / `returned_by` / `created_by` continue to be resolved exclusively from `@CurrentUser()` (the authenticated JWT user) in each controller, and no DTO in any of the three domains declares an identity-like field — re-confirmed, not assumed, for all three domains this round.

The `vesselName`/`note` independence Sales requirement was honored structurally: `note` is a separate DTO property, entity column, and service assignment from `vesselName`, with no code path reading one to populate the other.

`inventory.return_lines.condition` and the stock-restoration trigger (`inventory.returns_on_status_change()`) were not touched, per this task's explicit exclusion.

The Requisitions **update** endpoint (`PATCH /inventory/requisitions/:id`) was deliberately **not** extended to accept `borrowerName`/`note` — see §4 for the reasoning. Returns and Sales have no update endpoint of any kind (confirmed by inspecting both controllers), so there was nothing to extend there.

## 2. Exact files created and modified

### Created
- `ems-backend/apps/ems-api/src/database/migrations/1796186000000-InventoryDocumentFieldsV232.ts` — the migration (file only; not executed).
- `ems-backend/apps/ems-api/src/modules/inventory/requisitions/dto/v232-document-fields.dto.spec.ts` — 7 new DTO-validation tests for `borrowerName`/`note`.
- `ems-backend/apps/ems-api/src/modules/inventory/returns/dto/v232-document-fields.dto.spec.ts` — 7 new DTO-validation tests for `returnerName`/`actualReturnDate`/`note`.
- `ems-backend/apps/ems-api/src/modules/inventory/sales/dto/v232-document-fields.dto.spec.ts` — 6 new DTO-validation tests for the 5 Sales fields, including explicit `note`/`vesselName` independence tests.
- `ems-backend/docs/v232/v232-phase-1-backend-implementation-report.md` — this report.

### Modified
- `ems-backend/apps/ems-api/src/modules/inventory/requisitions/dto/create-requisition.dto.ts` — added `borrowerName?: string`, `note?: string` (both `@IsOptional() @IsString()`).
- `ems-backend/apps/ems-api/src/modules/inventory/requisitions/entities/requisition.entity.ts` — added `borrowerName`/`note` columns (`text`, nullable).
- `ems-backend/apps/ems-api/src/modules/inventory/requisitions/requisitions.service.ts` — `createRequisition()` now persists `dto.borrowerName ?? null` and `dto.note ?? null`.
- `ems-backend/apps/ems-api/src/modules/inventory/returns/dto/create-return.dto.ts` — added `returnerName?: string`, `actualReturnDate?: string` (`@IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/)` — see §4 for why both are needed), `note?: string`; added the `IsDateString`/`Matches` imports.
- `ems-backend/apps/ems-api/src/modules/inventory/returns/entities/return.entity.ts` — added `returnerName`/`note` columns (`text`, nullable) and `actualReturnDate` column (`date`, nullable).
- `ems-backend/apps/ems-api/src/modules/inventory/returns/returns.service.ts` — `createReturn()` now persists `dto.returnerName ?? null`, `dto.actualReturnDate ?? null`, `dto.note ?? null`.
- `ems-backend/apps/ems-api/src/modules/inventory/sales/dto/create-sale.dto.ts` — added `customerPhone?`, `customerTaxId?`, `customerAddress?`, `paymentMethod?`, `note?` (all `@IsOptional() @IsString()`).
- `ems-backend/apps/ems-api/src/modules/inventory/sales/entities/sale.entity.ts` — added `customerPhone`/`customerTaxId`/`customerAddress`/`paymentMethod`/`note` columns (`text`, nullable).
- `ems-backend/apps/ems-api/src/modules/inventory/sales/sales.service.ts` — `createSale()` now persists all 5 new fields (`?? null` each), independently of `vesselName`.

### Explicitly not modified
- `ems-backend/apps/ems-api/src/modules/inventory/requisitions/dto/update-requisition.dto.ts` — unchanged, see §4.
- `requisitions.controller.ts`, `returns.controller.ts`, `sales.controller.ts` — unchanged; each already passes its full `Body() dto` through to the service, so no controller-level change was needed for the new DTO fields to flow through.
- `requisitions.service.ts::findAll()/findOne()`, `returns.service.ts::findAll()/findOne()`, `sales.service.ts::findAll()/findOne()` — unchanged; each already returns the entity object directly, so the new columns are included automatically.
- No file under `stock-system/` was read for editing purposes, and none was modified (the frontend reference was read-only, per this task's own scope).
- `inventory.return_lines`, `return-line.entity.ts`, and the `returns_on_status_change()` trigger — unchanged, per explicit exclusion.
- No `.env` file, no previous migration file, no Git operation.

## 3. Migration — name and all 10 columns

**File:** `1796186000000-InventoryDocumentFieldsV232.ts`
**Class name:** `InventoryDocumentFieldsV2321796186000000`

| Table | Column | Type | Nullable |
|---|---|---|---|
| `inventory.requisitions` | `borrower_name` | `text` | yes |
| `inventory.requisitions` | `note` | `text` | yes |
| `inventory.returns` | `returner_name` | `text` | yes |
| `inventory.returns` | `actual_return_date` | `date` | yes |
| `inventory.returns` | `note` | `text` | yes |
| `inventory.sales` | `customer_phone` | `text` | yes |
| `inventory.sales` | `customer_tax_id` | `text` | yes |
| `inventory.sales` | `customer_address` | `text` | yes |
| `inventory.sales` | `payment_method` | `text` | yes |
| `inventory.sales` | `note` | `text` | yes |

`up()` adds exactly these 10 columns across 3 `ALTER TABLE` statements (one per table); `down()` drops exactly the same 10 columns, in reverse table order. No index, constraint, default, or `NOT NULL` was added on any of them. No other table, column, trigger, or prior migration file was touched. **This migration was created only — it was not executed, and no database of any kind was connected to in order to create or validate it.**

## 4. API endpoints and DTO changes

| Endpoint | DTO | New fields accepted |
|---|---|---|
| `POST /inventory/requisitions` | `CreateRequisitionDto` | `borrowerName?`, `note?` |
| `PATCH /inventory/requisitions/:id` | `UpdateRequisitionDto` | **None added** — see reasoning below |
| `POST /inventory/returns` | `CreateReturnDto` | `returnerName?`, `actualReturnDate?` (`YYYY-MM-DD`, validated via `@IsDateString()`), `note?` |
| `POST /inventory/sales` | `CreateSaleDto` | `customerPhone?`, `customerTaxId?`, `customerAddress?`, `paymentMethod?`, `note?` |

**Why `UpdateRequisitionDto` was not extended:** this task's own instructions ask to add update support "only if doing so is consistent with the existing update workflow and business rules." That endpoint's own accumulated history (readable in its own file comments, from the `v232 -- Inventory Requisition Expected Return Date`, `v232-R1`, and `v232-R2` rounds) repeatedly and explicitly establishes it as deliberately narrow: "the workflow had no generic update endpoint before this round — scoped narrowly to the one field this task asks to make updatable, not a general-purpose edit," and "Only one field is currently updatable through this endpoint." There is no stated business requirement, in this task or any prior one, that `borrowerName`/`note` need to be correctable after a requisition is created. Extending this endpoint to a second and third field without such a requirement would be exactly the kind of "unrelated refactoring or new abstraction" this task's own §8 asks to avoid, and would silently widen an endpoint three prior rounds went out of their way to keep narrow. **Returns and Sales have no update endpoint of any kind** (confirmed by reading both controllers in full this round — each has only `create`, `findAll`, `findOne`, `approve`, `reject`), so there was no update path to extend there either.

**Date-format validation finding and fix:** this task explicitly requires "Validate and handle the API date format `YYYY-MM-DD` consistently." The first implementation used `@IsDateString()` alone, following `CreateRequisitionDto.expectedReturnDate`'s own existing convention. Before finalizing, this was directly tested against `'2026-12-05T23:59:59.999Z'` (a full ISO 8601 date-**time** string) — `@IsDateString()` accepted it with **zero validation errors**, which does not satisfy "YYYY-MM-DD consistently" and does not match the frontend's own existing convention (`ReturnStockModal.tsx`'s `/^\d{4}-\d{2}-\d{2}$/.test(...)` guard). Fixed by adding `@Matches(/^\d{4}-\d{2}-\d{2}$/)` alongside the existing `@IsDateString()` — the combination now rejects both a full timestamp and a slash-separated date, while still rejecting an impossible calendar date (e.g. `2026-13-45`) that a bare regex alone would have let through. Verified directly (`node --test`): full-timestamp and slash-date inputs are now both rejected; a bare `YYYY-MM-DD` value still passes. Two tests covering this were added to `returns/dto/v232-document-fields.dto.spec.ts`.

`paymentMethod` was implemented as a plain `@IsString()` field, not a validated enum, even though the Stock System frontend's own type (`'cash' | 'transfer' | 'credit'`) constrains it client-side — this task's own column-type table specifies `TEXT`, not an enum type, and introducing an enum validator here would be a design decision beyond what was asked.

## 5. Entity and service changes

Covered in full in §2. Summarized: each entity gained exactly the columns listed in §3, each as a plain nullable `string | null` TypeORM `@Column`; each service's create method now spreads the corresponding DTO fields into the entity literal with `?? null`, immediately adjacent to the existing `evidenceImagePath ?? null` / `expectedReturnDate ?? null` / `vesselName ?? null` lines already following that same pattern, so the new code reads as a direct continuation of the existing convention rather than a new one.

## 6. GET response verification

**Verified by source-code inspection, not by an actual HTTP round-trip (no server was started and no database was queried — see §9).** `requisitions.service.ts::findAll()`/`findOne()`, `returns.service.ts::findAll()`/`findOne()`, and `sales.service.ts::findAll()`/`findOne()` (all three explicitly re-read this round) each call `this.dataSource.getRepository(<Entity>).find(...)` / `.findOne(...)` and return the resulting entity object as-is (plus `attachUserNames()`-resolved `*ByName` fields, and `lines` for `findOne()`). Since TypeORM populates every `@Column` an entity declares, and none of these methods filter or reshape the entity before returning it, the 10 new columns will appear in every `GET /inventory/requisitions`, `GET /inventory/requisitions/:id`, `GET /inventory/returns`, `GET /inventory/returns/:id`, `GET /inventory/sales`, and `GET /inventory/sales/:id` response once the migration is actually run against a real database — this is a structural guarantee from the existing code pattern, not something that required any new serialization code to achieve.

## 7. Tests executed and results

All tests below were run via Node's built-in test runner (`node --test`, via `-r ts-node/register -r tsconfig-paths/register`), the same mechanism this project's pre-existing `.spec.ts` files already use (confirmed by reading `requisition-expected-return-date.dto.spec.ts` before writing the new specs) — **no Jest install exists in this package**, and no test here opened a database connection.

- **26 DTO-level tests, all passing:**
  - 6 pre-existing tests in `requisitions/dto/requisition-expected-return-date.dto.spec.ts` — re-run unmodified to confirm no regression from this round's edits to `create-requisition.dto.ts`/`update-requisition.dto.ts`. All 6 still pass.
  - 7 new tests in `requisitions/dto/v232-document-fields.dto.spec.ts` — omission is backward-compatible; `borrowerName`/`note` accepted together and alongside `expectedReturnDate`; non-string values rejected; no `requestedBy`-like property exists on the Create DTO; `UpdateRequisitionDto` confirmed to still carry neither field.
  - 9 new tests in `returns/dto/v232-document-fields.dto.spec.ts` — omission is backward-compatible; all three fields accepted together; `actualReturnDate` accepts `YYYY-MM-DD` and rejects a non-date string, a full ISO 8601 date-time string, and a slash-separated date (the latter two added after the date-format finding below); non-string `returnerName`/`note` rejected; no `returnedBy`-like property exists on the DTO.
  - 6 new tests in `sales/dto/v232-document-fields.dto.spec.ts` — omission is backward-compatible; all 5 fields accepted together alongside `vesselName`; **explicit independence test** proving `note` and `vesselName` can be set separately without affecting each other's value; non-string values on all 5 fields rejected in one combined assertion; no `createdBy`-like property exists on the DTO.
  - Exact run output: `tests 28 / pass 28 / fail 0`.
- **Project-wide TypeScript type-check** (`npx tsc --noEmit -p tsconfig.json`): run after all edits. **Zero errors in any file this round touched** (migration, 3 DTOs, 3 entities, 3 services, 3 new spec files). 31 pre-existing errors were found elsewhere in the project (`modules/job-parts/*` and `modules/user-access/user-access.service.spec.ts`), confirmed unrelated to this round — none reference requisitions, returns, sales, or the new migration file. Reported here per this task's own "report unrelated issues separately without fixing them"; not fixed.

## 8. Tests NOT TESTED

- **Any test requiring a real or scratch database connection** — this task's own restrictions forbid executing any database query of any kind this round (stricter than a prior round's "scratch DB" allowance), so none was attempted. This includes:
  - The pre-existing `requisitions/requisition-expected-return-date.integration.spec.ts` and `requisitions/requisitions-patch-authorization.audit.spec.ts` (both confirmed, by inspection, to use `DataSource`/`getRepository` against a real connection) — not run this round.
  - Actually running the new migration (`up()`/`down()`) against any database, scratch or otherwise.
  - Any assertion that `requisitions.service.ts`, `returns.service.ts`, or `sales.service.ts` actually persist the new fields correctly when a real INSERT executes (only the DTO's validation and the service's literal construction were verified by source inspection; the actual SQL round-trip was not).
- **Any live HTTP request/response test** — no NestJS application instance was started, so `POST`/`GET` behavior was verified by reading the controller/service/DTO/entity source chain, not by an actual request. §6's GET-response conclusion is a structural inference from unmodified code, not an observed response body.
- **Whether `forbidNonWhitelisted: true` on the global `ValidationPipe`** (established in an earlier round) would reject an unexpected field sent alongside these new ones — this is an application-level pipe behavior that requires a running Nest app to exercise; not re-tested this round.

## 9. Confirmation: no database, no migration execution, no Live DB, no frontend changes

- **No database of any kind was queried or connected to at any point this round.**
- **The new migration file was created only — its `up()`/`down()` methods were never executed**, against Live DB, a scratch DB, or any other database.
- **Live DB was not accessed, read, or modified in any way.**
- **No file under `stock-system/` (frontend or otherwise) was modified.** It was read-only reference material, consistent with this task's own instruction.
- **No `.env` file was read, modified, or had any credential disclosed.**
- **No Git operation of any kind was performed** (no `git add`, `commit`, `push`, branch operation, or stash).
- **No previous migration file was modified or rewritten.**

## 10. Remaining work and known limitations

- **Running the migration** against a scratch database (built from the newest schema dump, per this project's own standing testing convention) to confirm the `ALTER TABLE` statements actually apply cleanly and the `down()` method cleanly reverts them, remains outstanding — explicitly deferred, since this round forbids any database query.
- **Live-request verification** (actually submitting a requisition/return/sale with the new fields through a running server and confirming the GET response reflects them) remains outstanding, for the same reason.
- **`inventory.return_lines.condition`** remains entirely out of scope, as instructed — it is not implemented, and the stock-restoration trigger was not touched. This was flagged as a separate future task by the v232 re-audit and remains exactly that here.
- **The Requisitions update endpoint was deliberately left unextended** (see §4) — if a future task establishes an actual business need to correct `borrowerName`/`note` after creation, that would be a new, separate decision requiring its own authorization, not an automatic consequence of this round's work.
- **No Stock System frontend change was made or proposed in code** — the frontend still does not send any of these 10 fields in its current request bodies (confirmed by the v232 re-audit); wiring the frontend to actually send them is separate, unstarted work, not touched by this backend-only round.
