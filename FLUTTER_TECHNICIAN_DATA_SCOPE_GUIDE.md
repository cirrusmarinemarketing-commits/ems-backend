# Flutter Technician API Data-Scope Guide

This guide describes the current backend contract after the Technician data-scope hardening in this task. It is guidance only; no Flutter code is changed here.

> **BREAKING CHANGE (backend identity model cleanup, claude_prompt.txt):**
> `/work-assignments`, `/work-progress-updates`, and `/device-user-map` no
> longer accept or return the query parameter or JSON field name they used
> before this round's rename. Every one of them now uses `userId` instead,
> matching `work-sessions`' existing convention. A Flutter build still
> sending the previous field name to `/work-assignments` (§"Recommended
> Technician jobs dashboard reads" below) will get an unfiltered/403
> result instead of its own scoped assignments, until it is updated to
> send `?userId=` — that client-side change is outside this backend-only
> task's scope and has not been made here.

## Verified identity mapping

- Use the UUID from `GET /auth/me` → `user.id` (the JWT `sub`) as the authenticated person's identity.
- The current TeamMember facade ID is the same `core.users.id`; `TeamMemberService.findByUserId(userId)` resolves that same row.
- `work_assignments.user_id` is exposed by the API as `userId` (renamed by this task from the field name it used before -- see the breaking-change note above); send the canonical `user.id` UUID.
- Work sessions use `userId`; technician reports use `technicianId`; attendance and compensation use `employeeId`. These are person foreign-key names, not different person identities in the current schema.
- `employeeCode` is a human-readable code and must never be used to scope or join records.

## Recommended Technician jobs dashboard reads

All routes below use `Authorization: Bearer <accessToken>`.

1. `GET /work-orders` — returns only Work Orders assigned to this user unless the caller has `work_orders.update`; the backend derives the user identity from the JWT and joins assignments server-side.
2. `GET /work-assignments?userId=<auth.me.user.id>` — use the authenticated UUID for `userId`. A caller without `work_assignments.read` must include exactly their own ID; missing or different IDs return 403. A manager with `work_assignments.read` may use the authorized broad list when needed.
3. `GET /work-sessions` — with no scope query, an ordinary Technician receives their own sessions. If requesting `?workOrderId=<assigned-work-order-id>`, the backend permits shared operational visibility of all sessions for that assigned Work Order. Do not use that behavior to discover unassigned Work Orders.
4. `GET /work-sessions/active?userId=<auth.me.user.id>` — required query parameter. Response is an object `{ "activeSession": <session object or null> }`, not a list. The backend rejects another user's ID unless caller has `work_orders.update`.
5. `GET /technician-reports` — ordinary Technician gets reports for their own canonical user ID; elevated `technician_reports.update` can see all.
6. `GET /app-attendance/status` — authenticated self status; it takes no user ID query.

The work-order, work-session and report lists return JSON arrays in their current handlers. Do not treat `limit` and `page` as implemented pagination on endpoints whose controller does not read those parameters.

## Schedule data without a broad collection

### Current backend behavior after this task

- `GET /work-orders/scheduling` now returns the intersection of scheduled-job IDs in the authenticated user's `hr.work_assignments` rows and scheduled-job records, for callers without `work_orders.update`.
- Callers with `work_orders.update` retain the full scheduled-job list.
- `GET /work-orders/scheduling/:scheduledJobId` now checks for a matching assignment before returning a row to non-elevated callers. An unassigned ID returns 403. Callers with `work_orders.update` retain detail access.
- An empty assignment set produces an empty list; it does not fall back to the company-wide schedule.

The dashboard may therefore call the existing scoped list if it needs all of the caller's scheduled jobs. If it already has a `scheduledJobId` from an assignment, it may call only that detail URL. Do not fetch schedules through `/work-orders/scheduling` on the assumption that a later client-side filter provides access control; the backend now scopes the list, but detail authorization still applies.

## Team-member metadata

- `GET /team-members/:auth.me.user.id` is the narrow lookup for the current Technician's own TeamMember facade record. It returns one object or 404 and still requires `team_members.read`.
- `GET /team-members` for a Technician without an **effective** `team_members.update` permission returns a one-element array containing only their own record (or an empty array if no matching user exists). An update code incompatible with the user's `access_scope` does not grant broad reads.
- A Technician changing the detail path ID to another person's ID receives 403 unless they have an effective `team_members.update` permission.
- Non-Technician roles with `team_members.read` retain their prior broad list/detail behavior. Users with `team_members.update` retain broad management access.
- The permission rollout migration grants `team_members.read` to Owner/Admin/Manager, Accountant, Viewer, and Staff; only Owner/Admin/Manager receive `team_members.update` there. The broad read-only list therefore remains the current non-Technician contract for Accountant/Viewer/Staff as well. `TeamMember.toJSON()` includes contact and employment fields, not only display names; reducing that response for read-only roles is a separate data-minimization policy decision and was not changed here to avoid breaking existing consumers.

Use the self detail route when only own department/employment fields are needed. If using the collection route for a Technician, handle the array form and do not assume it is a company roster.

## Joining and parsing rules

- Join Technician report to a session by `workSessionId` ↔ session `id`.
- Join session/assignment to a Work Order by `workOrderId` ↔ Work Order `id`.
- Join assignment/session to scheduled job by `scheduledJobId` ↔ Scheduled Job `id`.
- Match person records by canonical UUID fields. Do not join by names or `employeeCode`.
- `/work-assignments`, `/work-orders/scheduling`, `/work-sessions`, `/technician-reports` and `/work-orders` list handlers return arrays. `/work-sessions/active` returns the `{activeSession}` wrapper.
- An empty array means no records within the caller's authorized scope; distinguish that from 401 (no/invalid session) and 403 (permission or scope denied). Do not convert 403 to an unrestricted retry.

## Routes the fallback should avoid

- Do not request `/work-assignments` without `userId` as an ordinary Technician. It returns 403 unless the caller has broad assignment-read permission.
- Do not assume `/team-members` is a full roster for a Technician; the backend intentionally returns only self for ordinary Technician access.
- Do not request `/work-sessions/active` without `userId`, or parse it as a list.
- Do not make a broad administrative retry after a 403. Use the self-scoped route or show the permission error.
- `/technician/my-jobs` and `/technician/history` are still not registered backend routes. Continue composing from existing resources or handle their 404 fallback; this task did not introduce shortcut endpoints.

## Behavior changed by this task

1. Technician calls to `GET /work-orders/scheduling` are filtered to scheduled jobs assigned to the JWT user; existing `work_orders.update` callers retain all schedules.
2. Technician calls to `GET /work-orders/scheduling/:id` require an assignment; existing `work_orders.update` callers retain arbitrary detail access.
3. Technician calls to `GET /team-members` receive only their own record, and `GET /team-members/:id` is self-only unless the caller holds an effective `team_members.update` permission under the normal permission-domain/access-scope check.
4. `/work-sessions` contracts were not changed. Tests confirm their existing self-scope and assigned-Work-Order operational visibility. `/work-assignments`' own self-scope/assigned-Work-Order behavior is also unchanged, but see the breaking-change note at the top of this guide: its query-parameter/field name moved to `userId` by a later task.

## Remaining backend considerations

- Route guards and their permission grants remain required. If the Technician lacks `work_orders.read` or `team_members.read`, these endpoints still return 403; this task does not add grants.
- The scheduling scope uses explicit `hr.work_assignments.scheduled_job_id` records. A scheduled job with no assignment is not visible to an ordinary Technician via the scheduling list/detail, even if its project or vessel happens to match one of the user's other jobs.
- Work-session reads for an assigned Work Order intentionally include coworkers' sessions for that Work Order. This is the existing shared operations policy and was retained; GPS/session data for unrelated jobs remains inaccessible to ordinary users.
- No production deployment or live-data verification was performed. These are source/test-verified backend behaviors in the local repository only.
