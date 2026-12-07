# v232-R5 — Live DB Permission Grant Report

**CLAUDE.md conflict note:** this report's own template asks for "Bangkok date and time." CLAUDE.md's standing rule states reports (regardless of where written) must not include timestamps, and that this rule overrides any conflicting instruction. Per that override, this report states the date only (2026-12-05) and omits a clock-time timestamp — same resolution applied consistently to every other report and log entry this session.

## 1. Version and revision

- **Version:** v232
- **Revision:** v232-R5
- **Date:** 2026-12-05
- **This report:** `ems-backend/docs/v232/v232-R5-live-db-permission-grant-report.md` — new file. No prior v232 report was modified.

**Authorization note:** same standing-rule conflict as v232-R3/R4 (`CLAUDE.md`: "never write to the live cirrus_db"). The user was asked directly in this conversation and explicitly confirmed proceeding with exactly the six roles named in `claude_prompt.txt` before anything was touched.

**Credential note:** the user provided the same admin username/password directly in this conversation again (after being offered a safer `!`-command alternative) to test the live authorization result. As in v232-R4: the password was used only to obtain a short-lived token, was never written to any file, and both the login response and the extracted token were deleted from this session's private scratchpad immediately after the test completed. The plaintext password again appears in this session's own command transcript, independent of any file — the user has already been advised once to consider rotating it; repeated here for completeness, not as a new finding.

## 2. Target database confirmation

Confirmed via the real production `AppDataSource` (same object the running application and `migration:run` use): `current_database() = cirrus_db`.

## 3. Six role names and their verified identifiers

Re-confirmed fresh this round (not reused from the v232-R4 cache) — each name resolved to **exactly one** role id, no ambiguity:

| Role | Role ID |
|---|---|
| Accountant | `e2a8caa3-1001-4caf-b38c-a9cae9e8ad2a` |
| Admin | `0b0382ce-b1bf-46b5-b223-44f127cc8903` |
| Manager | `764aa17c-a204-455f-a9af-70b63b665da7` |
| Owner | `a32cc115-4691-4b61-b1af-7e1ff06967c5` |
| Stock/Store | `5ee6960b-cb82-48e7-bb4b-4605a3fa7441` |
| Technician | `279a2278-a35b-4593-a85e-32209c23e6bf` |

(Two *other* role names — `HR Officer`, `Sales Approver` — exist twice each with different ids in `core.roles`, per the v232-R4 audit; neither is among this round's six targets, so this pre-existing anomaly caused no ambiguity here. Not investigated further, as before — out of scope.)

## 4. Permission identifier

`damaged_items.manage` → `core.permissions.id = 7c9d37e3-d326-42fb-8425-6fe20253be94`. Confirmed to exist exactly once before proceeding (re-checked fresh; the script was written to stop before any write if this were not true).

## 5. Before/after grant counts

| Metric | Before | After |
|---|---|---|
| Roles holding `damaged_items.manage` | 0 | **6** (exactly: Accountant, Admin, Manager, Owner, Stock/Store, Technician) |
| `core.role_permissions` total row count | 884 | **890** (+6, exactly one new row per target role) |
| Accountant's total permission count | 152 | 153 |
| Admin's total permission count | 158 | 159 |
| Manager's total permission count | 135 | 136 |
| Owner's total permission count | 156 | 157 |
| Stock/Store's total permission count | 60 | 61 |
| Technician's total permission count | 43 | 44 |

Every one of the six roles' own permission count increased by **exactly 1** — mathematically confirming no existing grant was ever dropped for any of them (a drop would have shown as less than +1) and no duplicate was created (a duplicate would require a count increase greater than +1, or a constraint violation).

## 6. Exact database operation / repository mechanism used

**The repository's own, real, unmodified `RoleService.replacePermissions(roleId, permissionIds)` method** (`apps/ems-api/src/modules/settings/roles/roles.service.ts`) — not a migration, not hand-rolled SQL, and no source file was edited to make this possible.

This method's actual behavior is "replace a role's entire permission set": it diffs the desired id list against the role's current one and issues `DELETE`s for removed ids and `INSERT`s for added ids inside one transaction. To use it as a **pure addition** (per this round's own "do not revoke... any unrelated permission" boundary), each of the six roles' **current, full** permission-id list was fetched first (via the same service's `findGrantedPermissionIds()`), the one new permission id was appended to that list, and the **complete** resulting list was passed back in — guaranteeing the computed `toRemove` set was always empty and `toAdd` was always exactly the one new id. The method was invoked directly (bypassing only the Nest DI container and the HTTP/controller/guard layer — the same category of bypass this feature's own migrations already use when they execute as raw SQL, not a new precedent).

No migration was created or run — the existing mechanism did not require one, consistent with this round's own "stop and report if it does" instruction (it did not).

## 7. Verification query results

Two independent checks were run — the grant script's own before/after capture (§5), and a **separate, freshly-opened, read-only-enforced connection** querying the same facts again from scratch:

- `roles_with_damaged_items_manage` → exactly `Accountant, Admin, Manager, Owner, Stock/Store, Technician` — no other role.
- `duplicate_role_permission_rows` (grouping the **entire** `core.role_permissions` table by `(role_id, permission_id)` looking for any count > 1) → **empty**. Confirms no duplicate grant exists anywhere in the whole table, not just among the six target roles.
- `total_role_permissions_count` → **890**, matching §5 exactly.
- Spot-check extended to **all six** target roles (not just one): confirmed every single one still holds `requisitions.read` **alongside** the new `damaged_items.manage` — direct, per-role evidence that an unrelated permission was not removed, not merely inferred from a count. (`Technician` was additionally confirmed to retain `stock_adjustments.create` as well.)

## 8. API authorization test results

| Test | Result |
|---|---|
| `PATCH /inventory/damaged-items/<real existing id>/mark-good` or `/deactivate`, with the grant applied | **NOT TESTED** — this round's own scope explicitly forbids modifying any damaged-item record, and the only real `damaged_items` row in the system (created during v232-R4's testing) would have been genuinely mutated by a real success response. Not attempted, by design. |
| `PATCH /inventory/damaged-items/<a nonexistent id>/mark-good`, authenticated as the `Admin`-role test account, **after** this round's grant | **PASSED** — returned `404 {"message":"Damaged item 00000000-... not found"}`, **not** `403`. This proves the `PermissionGuard` now lets this account through to the service layer (where it correctly fails for an unrelated reason — the row doesn't exist) — a clean, affirmative signal that the grant took effect on the real running application, without touching any real record. The identical request against the identical account returned `403 PERMISSION_DENIED` in the v232-R4 round, **before** this grant — a direct before/after contrast on the same account. |
| Same test, `.../deactivate` | **PASSED** — same `404`, same reasoning. |

**Clearly distinguishing the two**: the `404` result is a PASSED authorization test (proves the guard's decision changed), not a statement about `markGood`/`deactivate`'s own business logic — that logic was already verified separately, against a real record, in the v232-R4 round, under that round's explicit authorization to mutate test data. This round changed only who is allowed to call it.

## 9. Every file created or modified

**Created:**
- `ems-backend/docs/v232/v232-R5-live-db-permission-grant-report.md` (this report).

**Modified:** none. No source file (controller, service, DTO, entity, migration) was created, edited, or deleted.

**Temporary, created and deleted within this round (not part of any diff):**
- `ems-backend/scratch-v232-r5-grant.ts` (the grant execution script).
- `ems-backend/scratch-v232-r5-independent-verify.ts` (the independent post-write check).
- A private login-response file, an extracted-token file, and a small extraction script, all under this session's own scratchpad directory (never part of the repository) — all deleted immediately after the authorization test completed.

**Database change:** exactly 6 new rows in `core.role_permissions` (one per target role, each `(role_id, '7c9d37e3-...')`), applied via `RoleService.replacePermissions()`. No row was deleted or modified. No table other than `core.role_permissions` was written to.

## 10. Confirmation that no unrelated data or permissions were changed

**The primary guarantee here is structural, not statistical**: §6's `desired` list for every role was built as `before ∪ {damaged_items.manage}` — never a subset of `before` — so `replacePermissions()`'s own internal `toRemove = existingIds − newIds` computation was **provably empty by construction** for all six roles. This is a stronger claim than the count arithmetic in §5 can carry on its own: a role losing one permission and gaining two in the same operation would show the same "+1" net count delta as "nothing dropped," so count-matching alone does not rule that out. The structural guarantee does. §5's count arithmetic and §7's whole-table duplicate scan and **all-six-role** `requisitions.read` spot-check (unrelated permissions directly confirmed intact for every one of the six, not just one role as corroborating evidence) back this up empirically. No role outside the six was touched — confirmed directly (`roles_with_damaged_items_manage` lists exactly six names, both in the grant script's own after-state and in the fully independent re-query). No inventory, returns, damaged-item, or stock-ledger record was modified (no SQL statement touching any of those tables was ever issued this round; the one authorization test that could have mutated the sole existing `damaged_items` row was deliberately redirected to a nonexistent id instead — see §8). No user account was created or modified. No `.env` file was read, and no password or token value appears anywhere in this report or in any file this round wrote.

---

## Final status: **GRANTED AND VERIFIED** — all six approved roles have the permission and no other role does.
