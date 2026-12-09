# ems-backend

NestJS + TypeORM + PostgreSQL backend for the Cirrus platform. See `ARCHITECTURE_EMS.md` in the repo root for the original module-scoping plan.

## Database migrations

`database/schema.sql` (repo root) is the frozen, hand-authored fresh-install DDL for the platform (15 schemas, 78 tables — see `DATABASE_V3.md`). TypeORM's `synchronize` is always `false`; schema changes go through migrations, never through editing `schema.sql` or entity auto-sync.

Copy `.env.example` to `.env` and set `DB_HOST`/`DB_PORT`/`DB_USERNAME`/`DB_PASSWORD`/`DB_DATABASE` for your local Postgres instance, then:

```
npm run migration:run       # apply all pending migrations
npm run migration:revert    # roll back the last applied migration
npm run migration:show      # list migrations and their applied status
npm run migration:generate -- apps/ems-api/src/database/migrations/SomeChange   # diff entities vs DB
npm run migration:create -- apps/ems-api/src/database/migrations/SomeChange     # empty migration file
```

`1788484990000-InitialSchema.ts` is migration 0001: it executes `database/schema.sql` verbatim against an empty database. Every schema change from here on ships as its own migration file under `apps/ems-api/src/database/migrations/`.

## Database account — single `postgres` credential, by explicit decision

`claude_prompt.txt` ("EMS Backend — Issue 1 Phase 2: Final Migration, Deployment & Verification"): the user has explicitly and finally decided to **keep the existing `postgres` connection configuration** for both migrations and the running application — not deferred, rejected outright as an approach. `DB_USERNAME`/`DB_PASSWORD` are not changed by any part of this deployment.

A separate, non-superuser least-privilege runtime role (`cirrus_app_runtime`) was designed and verified against a scratch database in an earlier round of this work, but was **never applied to any real deployment target** (confirmed via migration history before this decision was finalized). Per that decision, its migration (`1796197000000-LeastPrivilegeRuntimeRole.ts`) has been moved out of the active migration path — it now lives at `apps/ems-api/src/database/migrations-not-used/1796197000000-LeastPrivilegeRuntimeRole.ts.excluded` (excluded from TypeORM's `migrations/[0-9]*.{ts,js}` glob by both directory and extension, so `npm run migration:run` never sees or applies it), kept only as a reference for what was evaluated, not as a pending or available deployment step. It will not run against any database by default.

The supported, final configuration is: one `postgres` credential, used identically by `npm run migration:run` and the running application, exactly as it was before this work began.
# ems-backend
