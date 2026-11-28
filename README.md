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
# ems-backend
