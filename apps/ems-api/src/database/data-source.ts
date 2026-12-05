// TypeORM DataSource for the unified Cirrus platform database (all 15 schemas
// in a single `cirrus_db` — see DATABASE_V3.md). Used both by the running app
// (via @nestjs/typeorm) and by the TypeORM CLI for migrations:
//
//   npm run migration:run
//   npm run migration:revert
//   npm run migration:generate -- apps/ems-api/src/database/migrations/SomeChange
//   npm run migration:create -- apps/ems-api/src/database/migrations/SomeChange
//
// `synchronize` is permanently false: the schema is hand-authored SQL
// (database/schema.sql), never TypeORM auto-sync. Migration 0001 loads that
// file verbatim so a fresh database and `migration:run` produce the same
// result; every schema change after the initial freeze must ship as its own
// migration rather than an edit to schema.sql.
import 'dotenv/config';
import { join } from 'path';
import { DataSource, DataSourceOptions } from 'typeorm';

// EMS hardening (M3, claude_prompt.txt): same fix as app.module.ts's own
// `requireDbConfig` -- no shared util file between the two per this task's
// own edit scope, so duplicated here deliberately rather than introducing
// a new file. `=== undefined` only: an explicitly empty DB_PASSWORD
// (`.env.example`'s own documented default) is a legitimate trust-auth
// setup and must stay allowed.
function requireEnv(key: string): string {
  const value = process.env[key];
  if (value === undefined) {
    throw new Error(
      `Missing required environment variable: ${key}. Set it in ems-backend/.env (see ems-backend/.env.example).`,
    );
  }
  return value;
}

const common = {
  synchronize: false as const,
  logging: process.env.DB_LOGGING === 'true',
  entities: [
    join(__dirname, '..', '**', '*.entity.{ts,js}'),
    join(__dirname, '..', '..', '..', '..', 'libs', '**', '*.entity.{ts,js}'),
  ],
  // claude_prompt.txt ("v235-R5 -- TypeORM Migration CLI Isolation Fix"):
  // R3 reproduced a HIGH-severity hazard -- the previous glob,
  // `'*.{ts,js}'`, also matched the two `*.integration.spec.ts` files
  // that live directly inside this same `migrations/` directory
  // (`low-stock-alerts-module.integration.spec.ts`,
  // `inventory-item-activation-reorder-point-rollback.integration.spec.ts`).
  // ts-node/node import every file a glob matches to discover
  // MigrationInterface classes, so simply running `npm run
  // migration:run`/`migration:revert` also imported those two spec
  // files, auto-executing their `node:test` suites as a side effect --
  // one of which re-creates this feature's tables directly via SQL at
  // its own end (for its own test-isolation purposes, never anticipating
  // being auto-triggered by the CLI), leaving `schema_migrations` and
  // the physical schema disagreeing after a real `migration:revert`.
  //
  // Fix: match on `[0-9]*` instead of `*` -- every real migration file
  // in this project is named `<unix-ms-timestamp>-DescriptiveName.ts`
  // (digit-prefixed; confirmed by listing the entire directory), while
  // both spec files above, and any future non-migration file placed
  // here, are not. This is a positive match on the one invariant that
  // is actually true of every real migration filename, rather than an
  // enumeration of every possible non-migration filename pattern (an
  // equivalent `!(*.spec).{ts,js}` extglob exclusion would also work
  // but depends on the underlying glob engine's extglob support; a
  // plain `[...]` character class is supported identically everywhere).
  // It is written once, as `.{ts,js}`, so it applies unchanged to both
  // `ts-node` development execution (this file's own `.ts` source) and
  // any future compiled `.js` execution from `dist/` -- a real migration
  // file's digit-prefixed name is preserved verbatim by `tsc`
  // compilation, so the same pattern matches correctly in both modes.
  migrations: [join(__dirname, 'migrations', '[0-9]*.{ts,js}')],
  migrationsTableName: 'schema_migrations',
};

const options: DataSourceOptions = {
  type: 'postgres',
  host: requireEnv('DB_HOST'),
  port: Number(process.env.DB_PORT ?? 5432),
  username: requireEnv('DB_USERNAME'),
  password: requireEnv('DB_PASSWORD'),
  database: requireEnv('DB_DATABASE'),
  ...common,
};

export const AppDataSource = new DataSource(options);
