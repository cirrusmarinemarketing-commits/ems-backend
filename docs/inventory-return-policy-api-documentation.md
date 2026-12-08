# Inventory Return Policy — Backend API & Payload Documentation

**Audience**: frontend developers integrating with the existing EMS backend's inventory return-policy workflow, with particular focus on the `container_only` policy.

**Status**: documentation only. This document describes backend functionality that already exists in source and has been exercised against a disposable scratch database (see Section L). It implements, modifies, and deploys nothing.

**Base path**: every endpoint below is mounted under the API's global prefix, `/api/v1/ems` (set in `apps/ems-api/src/main.ts`). A path shown as `POST /inventory/returns` is reachable at `POST /api/v1/ems/inventory/returns`.

---

## A. Feature Overview

The inventory module lets an item's master record (`inventory.items`) declare a **return policy** (`return_policy`) that governs what happens when material issued against a requisition is later returned. Four policies exist: `full`, `partial`, `none`, and `container_only`.

`container_only` exists for items whose **material is consumed** on use (the backend's own example, confirmed in the migration comments: gases, liquids) but whose **packaging or container must still be returned** — e.g. a gas cylinder or a chemical drum. The item's stock unit and issue quantity are unchanged (e.g. still tracked in `kg`); only the *meaning* of a return against that item changes.

**The core distinction this policy introduces**: returning *material* and discharging a *container-return obligation* are different things.

- For `full`/`partial`, a return's `quantity` represents material physically coming back into stock, and (depending on `condition`) may credit `stock_ledger`.
- For `container_only`, a return's `quantity` represents acknowledgment that the full originally-issued quantity's container has been returned — it never credits stock, regardless of `condition`.

**Relationship between issued quantity and return quantity**: a requisition line's `quantity` (the amount issued) is the ceiling every return policy validates against. For `container_only` specifically, the *entire* issued quantity must be acknowledged in exactly one Return Request — there is no partial/staggered acknowledgment.

**What affects material inventory and what does not**:
- Requisition approval **always** debits `stock_ledger` (an `inventory.requisitions_on_status_change()` trigger effect) — this is identical for every return policy, because material is physically issued regardless of how its eventual return will be handled.
- Return approval's effect on `stock_ledger`/`damaged_items` depends on policy: `full`/`partial` can credit stock or quarantine a damaged item (depending on `condition`); `container_only` never does either, for any `condition`.

**`container_only` does not implement physical container inventory.** There is no container master, no container serial numbers, no container stock ledger, and no unit conversion between material and container counts. The backend only records that the container-return *obligation* tied to an issued quantity has been discharged.

---

## B. Return Policy Definitions

Verified directly against `inventory.returns_on_status_change()` (the trigger — see Section E) and `ReturnsService`/`InventoryItemService` (no application-layer policy branching exists outside this one trigger — confirmed by inspection; see Section L).

| Policy | Meaning | Quantity Requirement | Partial Return | Material Stock Effect |
|---|---|---|---|---|
| `full` | The entire issued quantity must be returned in one request; no partial returns against the line are ever accepted. | A single return line's `quantity` must exactly equal the requisition line's issued `quantity`, and no return line may already have been approved against it. Any other value raises `This part must be returned in full, in one request`. | **Not allowed.** | `condition = good` on an active part credits `stock_ledger` (`movement_type = 'return'`, positive quantity) and, if the part is deactivated, withholds the credit and appends an auto-generated `[AUTO-WITHHELD]` remark instead. `condition = damaged` creates an `inventory.damaged_items` quarantine row (no credit). `condition = lost` has no stock effect. |
| `partial` | Any number of returns may be submitted over time against the same requisition line, as long as their cumulative quantity never exceeds what was issued. | Each return line's `quantity`, added to every previously-approved return line's quantity against the same requisition line, must not exceed the requisition line's issued `quantity`. Exceeding it raises `Returned quantity would exceed the quantity originally issued`. | **Allowed**, cumulatively, with no minimum per request. | Same per-line, per-`condition` effect as `full` (good/damaged/lost), evaluated independently for every return line. |
| `none` | Returns are prohibited outright for this item. | Not applicable — any return line against this item is rejected at approval time before quantity is even considered. | **Not allowed** (rejected unconditionally). | None — the return is rejected before any stock-effect logic runs; `This part's return policy does not allow returns` is raised. |
| `container_only` | Confirms completion of the container-return obligation tied to one fully-issued quantity. Does not represent material returning to stock. | Identical shape to `full`: a single return line's `quantity` must exactly equal the requisition line's issued `quantity`, and no return line may already have been approved against it. Any other value raises `This part's container return obligation must be discharged in full, in one request`. | **Not allowed.** | **None, for any `condition` value.** The policy check is evaluated *before* `condition` in the trigger — `good`, `damaged`, and `lost` all produce zero stock-ledger rows and zero `damaged_items` rows. |

---

## C. API Endpoint Reference

All endpoints require a valid access token obtained through the application's existing login flow (`Authorization: Bearer <JWT>`, verified by `JwtAuthGuard`; not re-documented here as it is unrelated to the return-policy feature itself). Every protected route below is additionally gated as shown.

### C.1 — Inventory Item (`InventoryItemController`, `inventory/items`)

| # | Method | Path | Handler | Purpose | Auth | Permission |
|---|---|---|---|---|---|---|
| 1 | `GET` | `/inventory/items` | `findAll` | List/search items, including each item's `returnPolicy`. | JWT | `inventory.read` |
| 2 | `GET` | `/inventory/items/:id` | `findOne` | Fetch one item. | JWT | `inventory.read` |
| 3 | `POST` | `/inventory/items` | `create` | Create an item, including setting `returnPolicy` (e.g. `container_only`). | JWT | `inventory.update` |
| 4 | `PATCH` | `/inventory/items/:id` | `update` | Update an item, including changing `returnPolicy`. | JWT | `inventory.update` |

**Note on permission codes**: both create and update of an item are gated on `inventory.update`, not a separate `inventory.create` — confirmed directly in `items.controller.ts`'s own comment: catalog/master-data management is treated as one Store/Admin-tier capability.

**Path parameters**: `:id` — item UUID (any well-formed `8-4-4-4-12` hex UUID; not restricted to RFC4122 version bits — see Section D).

**Query parameters** (`GET /inventory/items` only, via `ItemsQueryDto`):
| Name | Type | Required | Notes |
|---|---|---|---|
| `search` | string | optional | Matches description, part code, stock code, or brand name (case-insensitive, partial). Only used when `page` is also present. |
| `page` | integer ≥ 1 | optional | **If omitted entirely, the response is a plain array** (byte-for-byte legacy shape). Supplying it switches to the paginated `{data, pagination}` shape. |
| `limit` | integer, 1–100 | optional, default `20` | Page size; only meaningful when `page` is present. |

**Request body**: see Section D (`CreateInventoryItemDto` / `UpdateInventoryItemDto`).

**Response status codes**: `200` (GET/PATCH), `201` (POST, Nest default for `@Post()`), `404` if `:id` does not exist (`PATCH`), `400` on validation failure or constraint violation, `403` on missing permission, `401` on missing/invalid token.

**Response body**: `InventoryItemView` (Section D) for single-item responses; a plain array of the same, or `{data: InventoryItemView[], pagination: {...}}`, for `findAll`.

### C.2 — Requisition (`RequisitionsController`, `inventory/requisitions`)

Documented only to the extent needed to show how an issued quantity becomes a return obligation — this is not a return-policy-specific endpoint set.

| # | Method | Path | Handler | Purpose | Auth | Permission |
|---|---|---|---|---|---|---|
| 5 | `POST` | `/inventory/requisitions` | `create` | Create a requisition (reserves stock by FIFO immediately on each line insert). | JWT | `requisitions.create` |
| 6 | `GET` | `/inventory/requisitions` | `findAll` | List requisitions (no nested `lines`). | JWT | `requisitions.read` |
| 7 | `GET` | `/inventory/requisitions/:id` | `findOne` | Fetch one requisition, with its `lines`. | JWT | `requisitions.read` |
| 8 | `POST` | `/inventory/requisitions/:id/approve` | `approve` | Approve — this is the point the issued quantity is debited from `stock_ledger` and becomes a return obligation. | JWT only | **None** — confirmed directly in the controller's own comment: "who is allowed to approve is not decided... no permission check of any kind." |
| 9 | `POST` | `/inventory/requisitions/:id/reject` | `reject` | Reject — releases the FIFO reservation, no obligation is ever created. | JWT only | **None**, same as `approve`. |

**Request bodies**: see Section D (`CreateRequisitionDto`/`CreateRequisitionLineDto`). `approve`/`reject` take no request body, only the `:id` path parameter.

**Response status codes**: `201` (`POST /inventory/requisitions`, `.../approve`, `.../reject` — Nest's default for `@Post()`; confirmed no `@HttpCode` override exists on any handler in `requisitions.controller.ts`), `200` (GET), `400` on validation failure or a trigger-raised business-rule violation, `404` if `:id` does not exist, `401`/`403` as above.

### C.3 — Return (`ReturnsController`, `inventory/returns`)

| # | Method | Path | Handler | Purpose | Auth | Permission |
|---|---|---|---|---|---|---|
| 10 | `POST` | `/inventory/returns` | `create` | Create a Return Request (status `pending`). Performs **no** quantity-vs-outstanding validation at this step — see Section E. | JWT | `requisitions.create` (reused — confirmed in `returns.controller.ts`'s comment: a return is "the same actor-tier action as creating... a requisition," not a distinct permission code). |
| 11 | `GET` | `/inventory/returns` | `findAll` | List returns (no nested `lines`). | JWT | `requisitions.read` (reused). |
| 12 | `GET` | `/inventory/returns/:id` | `findOne` | Fetch one return, with its `lines`. | JWT | `requisitions.read` (reused). |
| 13 | `POST` | `/inventory/returns/:id/approve` | `approve` | Approve — this is the point `inventory.returns_on_status_change()` runs all policy/quantity/stock-effect logic (Section E). | JWT only | **None** — same "not decided" reasoning as requisition approval. |
| 14 | `POST` | `/inventory/returns/:id/reject` | `reject` | Reject — no trigger logic runs; the return simply moves to `rejected`. | JWT only | **None.** |

**Path parameters**: `:id` — return UUID.

**Request bodies**: `create` takes `CreateReturnDto` (Section D). `approve`/`reject` take no body, only `:id`.

**Response status codes**: `201` (`POST /inventory/returns`, `.../approve`, `.../reject` — Nest's default for `@Post()`; confirmed no `@HttpCode` override exists on either handler, unlike `InventoryItemController.remove()`'s explicit `@HttpCode(204)`), `200` (GET), `400` on validation failure or a trigger-raised business-rule violation (Section E/H), `404` if `:id` does not exist, `401`/`403` as above.

### C.4 — Dashboard (`DashboardController`, `inventory/dashboard`)

| # | Method | Path | Handler | Purpose | Auth | Permission |
|---|---|---|---|---|---|---|
| 15 | `GET` | `/inventory/dashboard` | `getMonthly` | Monthly reporting bundle; its `itemsIssuedNotReturned` array is the one place outstanding-return information is exposed via an API (Section I). | JWT | `inventory.read` |

**Query parameters**:
| Name | Type | Required | Notes |
|---|---|---|---|
| `month` | string, `YYYY-MM` | optional | Defaults to the current month (server-side `Date`) when omitted. Only scopes the `totalSales`/`salesByCustomer`/`requisitionsByRequester` figures — **does not** scope `itemsIssuedNotReturned`, `partBalances`, or `lowStockItems`, which are always current-state snapshots regardless of `month` (confirmed directly in the query SQL and the service's own top-of-file comment). |

**Response body**: `DashboardMonthly` (Section D/I).

---

## D. Request and Response Payload Reference

### D.1 `CreateInventoryItemDto` (`POST /inventory/items`)

| Field | Type | Required | Default | Accepted values | Validation | Meaning | Example |
|---|---|---|---|---|---|---|---|
| `description` | string | required | — | any string | `@IsString()` | Human-readable item description. | `"Industrial Oxygen, 40L cylinder"` |
| `partCode` | string | required | — | letters/digits only | `@Matches(/^[A-Za-z0-9]+$/)` — the DB's own `chk_items_part_code_format` CHECK is the final, uppercase-only authority; lowercase input is normalized server-side. | Unique-ish human part code. | `"OXY40CONT"` |
| `brandId` | string (UUID) | required | — | existing `inventory.brands.id` | `@IsUuidLike()` | FK. | `"5741b013-e4df-4a08-89e9-5e11c2d6351b"` |
| `categoryId` | string (UUID) | required | — | existing `inventory.item_categories.id` | `@IsUuidLike()` | FK. | `"2271a7d1-9bb1-414b-88eb-d548ac5c2406"` |
| `unitId` | string (UUID) | required | — | existing `inventory.units.id` | `@IsUuidLike()` | FK — the material's stock unit (e.g. `kg`); unchanged by `container_only`. | `"483ad8ca-8be1-49dd-87a0-078063f575d8"` |
| `companyId` | string (UUID) | required | — | existing `core.companies.id` | `@IsUuidLike()` | FK. | `"053fedf9-3d0d-49aa-b1aa-f7940edf16ca"` |
| `unitPrice` | number | required | — | ≥ 0 | `@IsNumber() @Min(0)` | Master unit price. | `450.00` |
| `returnPolicy` | string (enum) | required | — | `"full"` \| `"partial"` \| `"none"` \| `"container_only"` | `@IsEnum(ReturnPolicy)` | The policy this document documents. | `"container_only"` |
| `imagePath` | string | optional | `null` | any string | `@IsString()` | Stored image reference. | `"items/oxy40.jpg"` |
| `isActive` | boolean | optional | `true` | `true`/`false` | `@IsBoolean()` | Whether the item can be issued through normal workflows. | `true` |
| `reorderPoint` | number | optional | `5` | ≥ 0 | `@IsNumber() @Min(0)` | Low-stock threshold. | `10` |
| `createdBy` | string (UUID) | required | — | existing `core.users.id` | `@IsUuidLike()` | **Client-supplied, not derived from the JWT** — confirmed directly in the controller (no `@CurrentUser()` on this route). | `"0a014319-191c-47cf-97a5-a1a173c201b7"` |

**Example request** — creating an inventory item with `return_policy = "container_only"`:

```json
POST /api/v1/ems/inventory/items
Authorization: Bearer <token>
Content-Type: application/json

{
  "description": "Industrial Oxygen, 40L cylinder",
  "partCode": "OXY40CONT",
  "brandId": "5741b013-e4df-4a08-89e9-5e11c2d6351b",
  "categoryId": "2271a7d1-9bb1-414b-88eb-d548ac5c2406",
  "unitId": "483ad8ca-8be1-49dd-87a0-078063f575d8",
  "companyId": "053fedf9-3d0d-49aa-b1aa-f7940edf16ca",
  "unitPrice": 450.00,
  "returnPolicy": "container_only",
  "createdBy": "0a014319-191c-47cf-97a5-a1a173c201b7"
}
```

**Example response** (`201`) — `InventoryItemView`, every field as actually assembled by `items.service.ts`'s `mapRow()`:

```json
{
  "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "description": "Industrial Oxygen, 40L cylinder",
  "partCode": "OXY40CONT",
  "stockCode": "ITM-000123",
  "unitPrice": "450.00",
  "returnPolicy": "container_only",
  "imagePath": null,
  "createdAt": "2026-12-08T03:00:00.000Z",
  "updatedAt": "2026-12-08T03:00:00.000Z",
  "createdBy": "0a014319-191c-47cf-97a5-a1a173c201b7",
  "updatedBy": null,
  "companyId": "053fedf9-3d0d-49aa-b1aa-f7940edf16ca",
  "companyName": "Cirrus Marine Co., Ltd.",
  "categoryId": "2271a7d1-9bb1-414b-88eb-d548ac5c2406",
  "categoryName": "Gases",
  "unitId": "483ad8ca-8be1-49dd-87a0-078063f575d8",
  "unit": "kg",
  "unitName": "Kilogram",
  "unitAbbreviation": "kg",
  "brandId": "5741b013-e4df-4a08-89e9-5e11c2d6351b",
  "brandName": "Example Brand",
  "isActive": true,
  "reorderPoint": "5.000"
}
```

`stockCode` is always server-computed (`inventory.items_set_stock_code()`) and can never be supplied by the client — illustrative value above, not a guaranteed format for new rows.

### D.2 `UpdateInventoryItemDto` (`PATCH /inventory/items/:id`)

Same field set as D.1, **all fields optional**, minus `createdBy`, plus `updatedBy` (optional, UUID, client-supplied). Any field omitted leaves its existing value untouched.

**Example request** — updating an item's return policy to `container_only`:

```json
PATCH /api/v1/ems/inventory/items/7c9e6679-7425-40de-944b-e07fc1f90ae7
Authorization: Bearer <token>
Content-Type: application/json

{
  "returnPolicy": "container_only",
  "updatedBy": "0a014319-191c-47cf-97a5-a1a173c201b7"
}
```

Response: the same `InventoryItemView` shape as D.1, re-fetched after the update.

### D.3 `CreateRequisitionDto` / `CreateRequisitionLineDto` (`POST /inventory/requisitions`)

| Field | Type | Required | Default | Validation | Meaning | Example |
|---|---|---|---|---|---|---|
| `evidenceImagePath` | string | optional | `null` | `@IsString()` | Supporting image. | `"evidence/req123.jpg"` |
| `expectedReturnDate` | string | optional | `null` | `@IsDateString()` | Expected return date (not enforced as a deadline). | `"2026-12-15"` |
| `borrowerName` | string | optional | `null` | `@IsString()` | Descriptive only — never used for identity. | `"J. Smith"` |
| `note` | string | optional | `null` | `@IsString()` | Free text. | `"For deck maintenance"` |
| `lines` | array | required, ≥ 1 | — | `@ArrayMinSize(1)` | Requisition lines. | — |
| `lines[].partId` | string (UUID) | required | — | `@IsUuidLike()` | The item being requisitioned. | `"7c9e6679-7425-40de-944b-e07fc1f90ae7"` |
| `lines[].quantity` | number | required | — | `@IsNumber() @Min(0.001)` | Issued quantity, in the item's stock unit. | `25` |

`requestedBy` is **never** a body field — resolved server-side from the JWT (`@CurrentUser()`).

**Example request** — issuing 25 kg of a `container_only` item:

```json
POST /api/v1/ems/inventory/requisitions
Authorization: Bearer <token>
Content-Type: application/json

{
  "lines": [
    { "partId": "7c9e6679-7425-40de-944b-e07fc1f90ae7", "quantity": 25 }
  ]
}
```

**Example response** (`201`) — `{requisition, lines}`:

```json
{
  "requisition": {
    "id": "a1b2c3d4-0000-0000-0000-000000000001",
    "requestedBy": "0a014319-191c-47cf-97a5-a1a173c201b7",
    "status": "pending",
    "reviewedBy": null,
    "reviewedAt": null,
    "evidenceImagePath": null,
    "createdAt": "2026-12-08T03:05:00.000Z",
    "expiresAt": "2026-12-09T03:05:00.000Z",
    "expectedReturnDate": null,
    "borrowerName": null,
    "note": null
  },
  "lines": [
    {
      "id": "b2c3d4e5-0000-0000-0000-000000000002",
      "requisitionId": "a1b2c3d4-0000-0000-0000-000000000001",
      "partId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      "quantity": "25.000",
      "unitPriceSnapshot": "450.00",
      "createdAt": "2026-12-08T03:05:00.000Z"
    }
  ]
}
```

`requestedByName`/`reviewedByName` are **not** present on this create response — they are only populated by `findAll()`/`findOne()`'s own `attachNames()` call, never by `create()`/`approve()`/`reject()`, which return the raw saved entity (confirmed directly in `requisitions.service.ts`).

Approving this requisition (`POST /inventory/requisitions/:id/approve`, no body) returns the same `Requisition` shape with `status: "approved"`, `reviewedBy`/`reviewedAt` set — and, as a side effect, debits `stock_ledger` by 25 and flips the FIFO reservation to `consumed`. This is the point the 25 kg becomes a return obligation.

### D.4 `CreateReturnDto` / `CreateReturnLineDto` (`POST /inventory/returns`)

| Field | Type | Required | Default | Accepted values | Validation | Meaning | Example |
|---|---|---|---|---|---|---|---|
| `evidenceImagePath` | string | optional | `null` | any string | `@IsString()` | Supporting image. | `"evidence/ret456.jpg"` |
| `returnerName` | string | optional | `null` | any string | `@IsString()` | Descriptive only. | `"J. Smith"` |
| `actualReturnDate` | string | optional | `null` | `YYYY-MM-DD` | `@IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/)` | Calendar date only — a full ISO timestamp is rejected. | `"2026-12-08"` |
| `note` | string | optional | `null` | any string | `@IsString()` | Free text. | `"Cylinder returned to store"` |
| `lines` | array | required, ≥ 1 | — | `@ArrayMinSize(1)` | Return lines. | — |
| `lines[].requisitionLineId` | string (UUID) | required | — | `@IsUuidLike()` | The requisition line this return discharges. | `"b2c3d4e5-0000-0000-0000-000000000002"` |
| `lines[].quantity` | number | required | — | `@IsNumber() @Min(0.001)` | **Zero is rejected here, at the DTO layer, before the database is ever reached** — the `return_lines_quantity_check` DB `CHECK (quantity > 0)` is a second, redundant layer, not the only one. For `container_only`, this must equal the full outstanding issued quantity (enforced at approval time by the trigger — Section E). | `25` |
| `lines[].condition` | string (enum) | optional | `"good"` | `"good"` \| `"damaged"` \| `"lost"` | `@IsOptional() @IsIn([...])` | Physical condition of the returned item. **For `container_only`, this value is still accepted and stored, but never affects stock** (Section F). | `"good"` |
| `lines[].remark` | string | required only if `condition = "damaged"` | `null` | non-blank string | `@ValidateIf(condition === 'damaged') @IsNotEmpty() @Matches(/\S/)`; the DB's own `return_lines_damaged_requires_remark` CHECK re-enforces the same rule. | Explanation, mandatory for `damaged`. | `"Visible dent on cylinder valve"` |

**`returnedBy` is never a body field** — resolved server-side from the JWT, same as requisitions.

**Example request** — creating a Return Request acknowledging the full 25 kg container-return obligation, condition `good`:

```json
POST /api/v1/ems/inventory/returns
Authorization: Bearer <token>
Content-Type: application/json

{
  "actualReturnDate": "2026-12-08",
  "note": "Empty cylinder returned to store",
  "lines": [
    {
      "requisitionLineId": "b2c3d4e5-0000-0000-0000-000000000002",
      "quantity": 25,
      "condition": "good"
    }
  ]
}
```

**Example response** (`201`) — `{return, lines}`:

```json
{
  "return": {
    "id": "c3d4e5f6-0000-0000-0000-000000000003",
    "returnedBy": "0a014319-191c-47cf-97a5-a1a173c201b7",
    "status": "pending",
    "reviewedBy": null,
    "reviewedAt": null,
    "evidenceImagePath": null,
    "createdAt": "2026-12-08T04:00:00.000Z",
    "expiresAt": "2026-12-09T04:00:00.000Z",
    "returnerName": null,
    "actualReturnDate": "2026-12-08",
    "note": "Empty cylinder returned to store"
  },
  "lines": [
    {
      "id": "d4e5f6a7-0000-0000-0000-000000000004",
      "returnId": "c3d4e5f6-0000-0000-0000-000000000003",
      "requisitionLineId": "b2c3d4e5-0000-0000-0000-000000000002",
      "quantity": "25.000",
      "createdAt": "2026-12-08T04:00:00.000Z",
      "condition": "good",
      "remark": null
    }
  ]
}
```

**Crucially: creating a Return Request performs no quantity-vs-outstanding check at all.** Confirmed directly in `ReturnsService.createReturn()` and its own comment: "Return requests never reserve stock... the return-policy/cumulative-quantity checks [happen] at approval time." A return for 10 kg against a 25 kg `container_only` obligation is **accepted** at creation — it is only rejected when approval is attempted (Section E/H).

### D.5 Approving/Rejecting a Return Request

`POST /inventory/returns/:id/approve` and `.../reject` take **no request body** — only the `:id` path parameter and the caller's identity (from the JWT).

**Example — approving the return above** (`201` — Nest's default for `@Post()`; no `@HttpCode` override exists on this handler):

```json
POST /api/v1/ems/inventory/returns/c3d4e5f6-0000-0000-0000-000000000003/approve
Authorization: Bearer <token>
```

```json
{
  "id": "c3d4e5f6-0000-0000-0000-000000000003",
  "returnedBy": "0a014319-191c-47cf-97a5-a1a173c201b7",
  "status": "approved",
  "reviewedBy": "0a014319-191c-47cf-97a5-a1a173c201b7",
  "reviewedAt": "2026-12-08T04:05:00.000Z",
  "evidenceImagePath": null,
  "createdAt": "2026-12-08T04:00:00.000Z",
  "expiresAt": "2026-12-09T04:00:00.000Z",
  "returnerName": null,
  "actualReturnDate": "2026-12-08",
  "note": "Empty cylinder returned to store"
}
```

No `lines` array is included in this response — approve/reject return the `Return` header entity only (confirmed in `returns.service.ts`; a client must call `GET /inventory/returns/:id` to see the lines again, with their persisted `condition`/`remark`).

**Example — rejecting instead** (`201`, same reasoning), same shape with `"status": "rejected"`.

### D.6 Retrieving Return Request Details (`GET /inventory/returns/:id`)

Returns `{...Return fields, returnedByName, reviewedByName, lines: ReturnLine[]}` — this is the one read endpoint where `lines` (with each line's `condition`/`remark`) is included.

```json
{
  "id": "c3d4e5f6-0000-0000-0000-000000000003",
  "returnedBy": "0a014319-191c-47cf-97a5-a1a173c201b7",
  "returnedByName": "J. Smith",
  "status": "approved",
  "reviewedBy": "0a014319-191c-47cf-97a5-a1a173c201b7",
  "reviewedByName": "A. Admin",
  "reviewedAt": "2026-12-08T04:05:00.000Z",
  "evidenceImagePath": null,
  "createdAt": "2026-12-08T04:00:00.000Z",
  "expiresAt": "2026-12-09T04:00:00.000Z",
  "returnerName": null,
  "actualReturnDate": "2026-12-08",
  "note": "Empty cylinder returned to store",
  "lines": [
    {
      "id": "d4e5f6a7-0000-0000-0000-000000000004",
      "returnId": "c3d4e5f6-0000-0000-0000-000000000003",
      "requisitionLineId": "b2c3d4e5-0000-0000-0000-000000000002",
      "quantity": "25.000",
      "createdAt": "2026-12-08T04:00:00.000Z",
      "condition": "good",
      "remark": null
    }
  ]
}
```

**Outstanding-return information is not retrievable through this endpoint** — it never computes or reports an "outstanding quantity" for a requisition line. That figure exists only via the dashboard (Section I).

---

## E. `container_only` Business Logic

All of the following is enforced inside the database trigger function `inventory.returns_on_status_change()` (bound as `trg_returns_on_status_change`, `BEFORE UPDATE ON inventory.returns`, firing only `WHEN (NEW.status IS DISTINCT FROM OLD.status)`), evaluated once per return line, only when a return transitions to `status = 'approved'`.

1. **The entire outstanding issued quantity must be acknowledged in one Return Request.** For each return line, the trigger reads `v_policy` from the line's item and, for `container_only`, checks `v_already_returned > 0 OR v_line.quantity <> v_line.requisition_quantity` — i.e. nothing must have been previously approved against this requisition line, and this line's quantity must exactly equal the originally issued quantity.
2. **Partial or staggered returns are not allowed.** The same check above rejects any value other than the exact full issued quantity; there is no cumulative-acceptance path for this policy (unlike `partial`).
3. **The submitted quantity must equal the originally issued quantity when there are no previously approved returns.** This is exactly the condition in point 1 — if `v_already_returned = 0`, the only accepted `quantity` is the requisition line's own issued quantity.
4. **The quantity acknowledges a discharged obligation, not material returned to stock.** Enforced by placing the `container_only` check *first* in the stock-side-effect `IF` chain (`IF v_policy = 'container_only' THEN NULL; ELSIF v_line.condition = 'good' THEN ...`) — no `condition` branch below it is ever reached for this policy.
5. **Zero quantity is invalid under the existing database constraint.** `inventory.return_lines`'s `return_lines_quantity_check CHECK (quantity > 0)` is the database-level backstop; in practice, the `CreateReturnLineDto`'s own `@Min(0.001)` rejects a zero or negative quantity at the API layer first (Section D.4), so the DB constraint is a defense-in-depth layer, not the only one.
6. **The approved request discharges the outstanding obligation.** Discharge is represented implicitly: the dashboard's outstanding-quantity calculation (Section I) sums approved `return_lines.quantity` against the requisition line regardless of policy, so once an exactly-matching `container_only` line is approved, that calculation reaches `0` and the line disappears from the "outstanding" result set. There is no separate "discharged" flag or status value.
7. **A second request cannot discharge an obligation already completed.** Because `v_already_returned` is computed from every previously-*approved* return line against the same requisition line, a second `container_only` return attempt — any quantity — finds `v_already_returned > 0` and is rejected with the same `This part's container return obligation must be discharged in full, in one request` message.

**How the trigger enforces all of this**: the function runs an `IF v_policy = 'none' ... ELSIF v_policy = 'full' ... ELSIF v_policy = 'container_only' ... ELSE [partial] ...` chain for quantity validation, then a **second**, independent `IF v_policy = 'container_only' THEN NULL ELSIF v_line.condition = 'good' ... ELSIF v_line.condition = 'damaged' ... ELSE [lost] ...` chain for stock side effects. These two chains are evaluated separately for every return line in the approved return — quantity validation never looks at `condition`, and the stock-effect chain's `container_only` branch is checked ahead of `condition`, by construction, so no condition value can ever reach a stock-crediting or quarantine branch for this policy.

---

## F. Return-Line Condition Behavior

`inventory.return_line_condition` remains exactly `good` / `damaged` / `lost` — **no new condition value exists or was added for `container_only`.**

| Condition | Normal Material Return (`full`/`partial`) | `container_only` |
|---|---|---|
| `good` | Credits `stock_ledger` (`movement_type='return'`, positive quantity) — unless the part is deactivated, in which case the credit is withheld and an auto-generated `[AUTO-WITHHELD]` remark is appended instead. | **No material stock credit.** The `container_only` policy check is evaluated before `condition` is even inspected. |
| `damaged` | Creates an `inventory.damaged_items` quarantine row (and its `damaged_item_status_history` entry); no stock credit. | **No quarantine record.** |
| `lost` | No stock credit, no quarantine — already a no-op branch for every policy. | **No material stock movement** — same no-op outcome as always, for a different structural reason (the policy branch, not the condition's own pre-existing no-op). |

`lost` is **not** a special container-return condition, and is not repurposed or redefined by this feature — it behaves identically (a no-op) whether or not the item uses `container_only`; the two are only coincidentally the same outcome.

A caller may submit any of the three condition values against a `container_only` line — the DTO and the `return_lines_damaged_requires_remark` CHECK (e.g. `remark` required when `condition = "damaged"`) still apply exactly as normal — but the trigger's own `container_only`-first branch guarantees none of them produce a material-stock side effect.

---

## G. Complete API Workflow

Single consistent example: an oxygen cylinder item, 25 kg issued, 25 kg acknowledged as returned.

**1. Configure an inventory item with `container_only`**

```
POST /inventory/items
{ ..., "returnPolicy": "container_only" }
→ 201, InventoryItemView with returnPolicy: "container_only"
```

**2. Create and process a requisition**

```
POST /inventory/requisitions
{ "lines": [{ "partId": "<item-id>", "quantity": 25 }] }
→ 201, { requisition: {status: "pending", ...}, lines: [{quantity: "25.000", ...}] }
```

**3. Issue the material (= approve the requisition)**

```
POST /inventory/requisitions/<requisition-id>/approve
→ 200, { ..., status: "approved", reviewedBy: "<user-id>", reviewedAt: "..." }
```
Side effect: `stock_ledger` debited −25 for this part; the FIFO reservation is marked `consumed`. This 25 kg is now an outstanding return obligation (visible via Section I's dashboard query).

**4. Create a Return Request for the full outstanding quantity**

```
POST /inventory/returns
{ "lines": [{ "requisitionLineId": "<requisition-line-id>", "quantity": 25, "condition": "good" }] }
→ 201, { return: {status: "pending", ...}, lines: [{quantity: "25.000", condition: "good", ...}] }
```

**5. Submit the Return Request** — step 4 *is* the submission; there is no separate "submit" call. The return is created directly in `pending` status, awaiting approval.

**6. Approve the Return Request**

```
POST /inventory/returns/<return-id>/approve
→ 200, { ..., status: "approved", reviewedBy: "<user-id>", reviewedAt: "..." }
```
This is the point `inventory.returns_on_status_change()` runs: validates the 25 kg exactly matches the outstanding issued quantity (Section E), then skips all stock-effect branches because `return_policy = 'container_only'`.

**7. Verify the obligation is discharged**

```
GET /inventory/dashboard
→ itemsIssuedNotReturned does not include this requisition line any more
  (issuedQuantity − returnedQuantity = 0, filtered out by the query's own outstanding > 0 condition)
```

**8. Verify no material stock increase or side effects**

There is no dedicated "stock effects for this return" endpoint; this is verified at the database level (confirmed directly, and exercised in a scratch-database integration test — Section L), not through any API response field: no new `inventory.stock_ledger` row and no new `inventory.damaged_items` row exist for this part after step 6, regardless of the `condition` value submitted in step 4.

---

## H. Validation and Error Handling

Response shapes below are Nest's actual default `HttpException` body shape in this codebase: `{statusCode, message, error}`, with an additional `errorCode` field **only** where the throwing code explicitly supplies one (confirmed directly in `@nestjs/common`'s `HttpException.createBody()` and this project's own call sites — not every 400 carries `errorCode`).

| Scenario | Where enforced | Status | Body shape | Notes |
|---|---|---|---|---|
| Incomplete (partial) quantity for `container_only`/`full` | DB trigger, approval time | `400` | `{statusCode:400, message: "This part's container return obligation must be discharged in full, in one request", error:"Bad Request"}` (for `full`: `"This part must be returned in full, in one request"`) | **No `errorCode` field** — `rethrowDbError()` wraps the raw Postgres `RAISE EXCEPTION` (code `P0001`) message as a plain `BadRequestException` with no options. |
| Quantity exceeding outstanding (any policy, approval time) | DB trigger | `400` | `{statusCode:400, message:"Returned quantity would exceed the quantity originally issued", error:"Bad Request"}` | Only reachable for `partial` — `container_only`/`full` reject *any* mismatch (over or under) with their own message above, never this one. |
| Duplicate/subsequent return against an already-discharged `container_only`/`full` obligation | DB trigger | `400` | Same message as "incomplete quantity" above | The trigger cannot distinguish "second attempt" from "wrong quantity on the first attempt" — both produce the identical message, since both fail the same `v_already_returned > 0 OR quantity <> issued` check. |
| Prohibited return policy (`none`) | DB trigger | `400` | `{statusCode:400, message:"This part's return policy does not allow returns", error:"Bad Request"}` | Rejected before quantity is even considered. |
| Invalid return-line `condition` value | `CreateReturnLineDto` (`@IsIn`) | `400` | `{statusCode:400, message:["condition must be one of the following values: good, damaged, lost"], error:"Bad Request", errorCode:"VALIDATION_FAILED"}` | Caught before the request reaches the service — `message` is an array (Nest's default `ValidationPipe` shape), and `errorCode` **is** present here (set globally in `main.ts`'s `ValidationPipe` `exceptionFactory`). A new condition value (e.g. `"container_only"`) is **rejected** — no such value exists. |
| Missing required field (e.g. `lines`, `partId`, `quantity`) | respective DTO | `400` | Same `VALIDATION_FAILED` shape as above | `whitelist: true, forbidNonWhitelisted: true` globally — an unrecognized extra field is also rejected this way, not silently dropped. |
| `remark` missing when `condition = "damaged"` | `CreateReturnLineDto` (`@ValidateIf`), then DB `return_lines_damaged_requires_remark` CHECK as a second layer | `400` | DTO-layer: `VALIDATION_FAILED` shape. DB-layer (only reachable if the DTO check is ever bypassed): Postgres's own constraint-violation text verbatim — **not a custom message**, and this document does not invent one. | Two independent layers, confirmed by direct inspection — not merely described. |
| Unauthorized access (missing/invalid/expired token) | `JwtAuthGuard` | `401` | `{statusCode:401, message:"Missing bearer token" \| "Invalid or expired token" \| "Invalid token payload" \| "User no longer exists" \| "This account has been deactivated", error:"Unauthorized", errorCode:"AUTHENTICATION_REQUIRED"}` | Exact message depends on which specific check failed — all five share the same `errorCode`. |
| Insufficient permissions | `PermissionGuard` → `PermissionsService.assertPermission` | `403` | `{statusCode:403, message:"Missing permission: <code>", error:"Forbidden", errorCode:"PERMISSION_DENIED"}` | Does **not** apply to the four `approve`/`reject` routes (Section C) — those have no `PermissionGuard` at all, only `JwtAuthGuard`. |
| Invalid entity ID format (e.g. a malformed UUID in a path param) | `PostgresExceptionFilter` (global, catches Postgres `22P02`) | `400` | `{statusCode:400, message:"Invalid id format", error:"Bad Request"}` | No `errorCode`. This is a global filter, not a per-controller check — no controller in this app uses `ParseUUIDPipe`. |
| Referenced entity does not exist (e.g. nonexistent `:id`) | respective service, `NotFoundException` | `404` | `{statusCode:404, message:"<Entity> <id> not found", error:"Not Found"}` | No `errorCode`. |
| Foreign-key / unique / restrict violation (e.g. creating an inventory item with a nonexistent `brandId`/`categoryId`/`unitId`/`companyId`) | `rethrowDbError()` | `409` | `{statusCode:409, message:"<raw Postgres error message>", error:"Conflict"}` | No `errorCode`. **Not** the right status for a nonexistent `requisitionLineId` on a return line — see the row directly below; `return_lines` does have a real `return_lines_requisition_line_id_fkey` FK constraint, but the `BEFORE INSERT` ownership trigger runs first and raises its own `400` before that constraint is ever checked. |
| Return line references a requisition line the caller did not request, **or references one that does not exist at all** | `inventory.return_lines_check_ownership` (DB trigger, `BEFORE INSERT ON return_lines`) | `400` | `{statusCode:400, message:"A return can only include lines from the returner's own requisitions", error:"Bad Request"}` | Fires at **creation** time (`POST /inventory/returns`), not approval time — distinct from every other check in this table. `ReturnsService.createReturn()` performs no existence pre-check on `requisitionLineId` (unlike `RequisitionsService.createRequisition()`'s explicit `partId` lookup) — the trigger's own `SELECT ... WHERE rl.id = NEW.requisition_line_id` simply finds no row for a nonexistent ID, leaving its `v_requester` variable `NULL`, which `IS DISTINCT FROM` the real `v_returner` — so a nonexistent ID produces this exact same message, not a `404` or `409`. |
| Approving a return/requisition after its 24-hour expiry | DB trigger | `400` | `{statusCode:400, message:"Cannot approve a return after its 24-hour expiry", error:"Bad Request"}` (requisitions: `"...a requisition after its 24-hour expiry"`) | A background expiry process also flips stale `pending` rows to `expired` on read, before this check is even reached in most real flows. |
| Any other unhandled `QueryFailedError` | `PostgresExceptionFilter` (fallback branch) | `500` | `{statusCode:500, message:"Internal server error", errorCode:"INTERNAL_SERVER_ERROR"}` | Logged server-side with the real Postgres error code/message/query text; never exposed to the client. |

---

## I. Dashboard and Outstanding Return Calculation

**Which API exposes outstanding-return information**: `GET /inventory/dashboard` (`DashboardController.getMonthly`, permission `inventory.read`). The relevant field is `itemsIssuedNotReturned`, an array of:

```ts
{ requisitionLineId: string; partId: string; description: string;
  issuedQuantity: string; returnedQuantity: string; outstandingQuantity: string }
```

**How outstanding quantities are calculated** (exact SQL, `dashboard.service.ts`):

```sql
SELECT rl.id AS "requisitionLineId", rl.part_id AS "partId", i.description,
  rl.quantity::text AS "issuedQuantity",
  COALESCE(ret_sum.returned, 0)::text AS "returnedQuantity",
  (rl.quantity - COALESCE(ret_sum.returned, 0))::text AS "outstandingQuantity"
FROM inventory.requisition_lines rl
JOIN inventory.requisitions r ON r.id = rl.requisition_id AND r.status = 'approved'
JOIN inventory.items i ON i.id = rl.part_id AND i.return_policy <> 'none'
LEFT JOIN (
  SELECT rtl.requisition_line_id, SUM(rtl.quantity) AS returned
  FROM inventory.return_lines rtl
  JOIN inventory.returns rt ON rt.id = rtl.return_id AND rt.status = 'approved'
  GROUP BY rtl.requisition_line_id
) ret_sum ON ret_sum.requisition_line_id = rl.id
WHERE (rl.quantity - COALESCE(ret_sum.returned, 0)) > 0
```

**How approved return-line quantities are counted**: summed from `return_lines.quantity` for every `approved` return, grouped by `requisition_line_id` — **regardless of `condition`**. A `container_only` line's `quantity` counts toward `returnedQuantity` exactly the same way a `full`/`partial` line's would, even though it produced zero stock-ledger effect.

**How `container_only` appears in this calculation**: the `JOIN` condition is `i.return_policy <> 'none'` — `container_only` is included automatically, with no code path specific to it. No change was required in this file to support the feature (confirmed directly; this file was not modified when `container_only` was implemented).

**What happens after the obligation is discharged**: once `returnedQuantity` equals `issuedQuantity`, `outstandingQuantity` computes to `0`, and the row is excluded by the query's own `> 0` filter — the requisition line simply stops appearing in `itemsIssuedNotReturned`. There is no separate "discharged" flag, no notification, and no historical record of discharge exposed through this or any other endpoint beyond the return itself remaining queryable via `GET /inventory/returns/:id`.

**Important scoping note**: `itemsIssuedNotReturned` (along with `partBalances` and `lowStockItems`) is **not** filtered by the `month` query parameter — it is always a current-state snapshot, confirmed directly in the SQL (no `targetMonth` parameter appears in this query) and in the service's own top-of-file comment.

---

## J. Permissions and Access Control

| Endpoint | Authentication | Permission check | Role restriction |
|---|---|---|---|
| `GET /inventory/items`, `GET /inventory/items/:id` | Required (JWT) | `inventory.read` | None beyond holding the permission. |
| `POST /inventory/items`, `PATCH /inventory/items/:id` | Required (JWT) | `inventory.update` | None beyond holding the permission — **not** `inventory.create` for either operation. |
| `POST /inventory/requisitions` | Required (JWT) | `requisitions.create` | None beyond holding the permission. |
| `GET /inventory/requisitions`, `GET /inventory/requisitions/:id` | Required (JWT) | `requisitions.read` | None beyond holding the permission. |
| `PATCH /inventory/requisitions/:id` | Required (JWT) | `requisitions.create` (reused) | **Ownership-checked at the service layer**: the caller must be the requisition's own `requestedBy`, enforced after the permission check, independent of role. |
| `POST /inventory/requisitions/:id/approve`, `.../reject` | Required (JWT) | **None** | Confirmed directly in source: "who is allowed to approve is not decided... no permission check of any kind" — any authenticated user can approve or reject any requisition today. |
| `POST /inventory/returns` | Required (JWT) | `requisitions.create` (reused) | None beyond holding the permission. |
| `GET /inventory/returns`, `GET /inventory/returns/:id` | Required (JWT) | `requisitions.read` (reused) | None beyond holding the permission. |
| `POST /inventory/returns/:id/approve`, `.../reject` | Required (JWT) | **None** | Same as requisition approve/reject — any authenticated user can approve or reject any return today. |
| `GET /inventory/dashboard` | Required (JWT) | `inventory.read` | None beyond holding the permission. |

**This document does not assume any role has any of the above permissions merely because its name suggests it should.** Which roles currently hold `inventory.read`/`inventory.update`/`requisitions.create`/`requisitions.read` is a `core.role_permissions` data question, not a source-code question, and is **out of scope for this document** (not inspected this round — see Section L).

---

## K. Frontend Integration Notes

- **Identifying `container_only`**: read `returnPolicy` from the `InventoryItemView` returned by `GET /inventory/items`/`GET /inventory/items/:id` — compare against the literal string `"container_only"`.
- **Constructing the Return Request payload**: identical shape to any other policy's return (`POST /inventory/returns`, Section D.4) — there is no `container_only`-specific field or endpoint. The distinguishing behavior is entirely server-side, at approval time.
- **Representing the full-quantity requirement**: before building the form, fetch the requisition line's issued quantity (via `GET /inventory/requisitions/:id`) and/or the dashboard's `outstandingQuantity` (Section I) for that line, and pre-fill or lock the return-line `quantity` field to that exact value for a `container_only` item. The backend will reject anything else at approval time, but **does not reject it at creation time** (Section D.4) — a frontend that wants to catch this earlier than approval must do so itself; the backend provides no "preview/validate" endpoint for this.
- **Preventing partial-quantity submission**: client-side only, for now — there is no dedicated "is this quantity valid" check endpoint. The authoritative rejection happens on `POST /inventory/returns/:id/approve`.
- **Handling approval failures**: `POST .../approve` can return `400` with one of the exact messages in Section H. A frontend should match on these message strings (there is no dedicated machine-readable `errorCode` for any of the trigger-raised business-rule messages — confirmed in Section H) if it wants to show a tailored message rather than a generic failure.
- **Displaying the discharged obligation**: there is no "discharged" boolean or timestamp anywhere in the API. A frontend must infer discharge by either (a) re-fetching the dashboard's `itemsIssuedNotReturned` and confirming the line is absent, or (b) comparing `GET /inventory/requisitions/:id`'s line quantity against the sum of approved `GET /inventory/returns` lines referencing it — the backend does not compute or expose this sum directly outside the dashboard.
- **Avoiding a false "material stock increase" display**: a `container_only` return's approval never changes `inventory.stock_ledger` or any balance view (`part_balances`, `part_balances_available`) — a frontend showing stock levels needs no special-casing to avoid a false increase, because there is nothing to suppress; simply do not assume every approved return implies a stock-level change.
- **Explicitly not yet implemented in any frontend project** (confirmed by a repo-wide search of `ems-frontend/src`): there is currently no UI surface for selecting `returnPolicy` on an item, nor any dedicated `container_only` return-submission flow. Everything in this section describes what the backend supports today, not what any existing screen does.

This document does not design or implement any frontend UI.

---

## L. Known Limitations and Integration Gaps

| Item | Status |
|---|---|
| `container_only` enum value exists on `inventory.return_policy`; trigger enforces all 7 rules in Section E | **Implemented and verified** — live-executed against a disposable scratch database (migration run/revert/re-run cycle, plus a 12-test suite covering every rule in Section E and regression coverage for `full`/`partial`/`none`), per the preceding implementation round in this same file. Not re-verified in this documentation round (read-only; no database was connected to — see below). |
| `ReturnPolicy` TypeScript enum includes `CONTAINER_ONLY`; both item DTOs accept it via existing `@IsEnum`/`@IsIn` validation | **Implemented and verified**, same prior round. |
| Dashboard's outstanding-quantity query already includes `container_only` correctly, with no code change | **Implemented and verified**, same prior round. |
| Every endpoint, permission, and payload shape described in Sections C/D/J | **Implemented, source-verified this round** — read directly from the current controller/DTO/service/guard source, not recalled from memory or an older report. **Not independently re-executed this round** (this is a documentation-only task; no scratch or live database was connected to — see Section 6 of the task's own boundaries). |
| Example JSON values (IDs, timestamps, names) throughout Section D/G | **Illustrative, not live-captured** — no credentials, tokens, or production data were used; values like company/brand names are invented placeholders, not real production rows. |
| Which roles hold `inventory.read`/`inventory.update`/`requisitions.create`/`requisitions.read` in any deployed environment | **Not implemented in this document** — explicitly out of scope; this is `core.role_permissions` data, not source code, and this task's own boundaries forbid connecting to any database. |
| Whether this backend code (the `container_only` migrations and trigger) is deployed to the production/live database | **Not implemented, not claimed** — a scratch-database test proves the code is correct, not that it is deployed. No evidence of live deployment was sought or found this round, per this document's own accuracy rules. |
| Frontend support for `container_only` (item form, return submission flow, obligation display) | **Requires future frontend work** — confirmed absent from `ems-frontend/src` by direct search; see Section K. |
| A dedicated "preview/validate return quantity before approval" endpoint | **Not implemented** — the only authoritative quantity check happens at `POST /inventory/returns/:id/approve`, via the database trigger; no such preview endpoint exists anywhere in this controller set. |
| A machine-readable `errorCode` for trigger-raised business-rule rejections (Section H) | **Not implemented** — `rethrowDbError()` wraps these as plain `BadRequestException`s with no `errorCode`, unlike validation-pipe and guard-originated errors, which do carry one. |

---

*This document was produced by inspecting `inventory-item.entity.ts`, `create-inventory-item.dto.ts`, `update-inventory-item.dto.ts`, `items.controller.ts`, `items.service.ts`, `items-query.dto.ts`, `requisitions.controller.ts`, `requisitions.service.ts`, `create-requisition.dto.ts`, `returns.controller.ts`, `returns.service.ts`, `create-return.dto.ts`, `return.entity.ts`, `return-line.entity.ts`, the current body of `inventory.returns_on_status_change()` (migration `1796191000000-ContainerOnlyReturnTrigger.ts`), `dashboard.service.ts`, `dashboard-query.dto.ts`, `jwt-auth.guard.ts`, `permission.guard.ts`, `permissions.service.ts`, `require-permission.decorator.ts`, `current-user.decorator.ts`, `is-uuid-like.ts`, `main.ts`, `postgres-exception.filter.ts`, and `db-error.util.ts`, all read directly from the current working tree on 2026-12-08.*
