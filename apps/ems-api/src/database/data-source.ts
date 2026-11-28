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
  migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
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
