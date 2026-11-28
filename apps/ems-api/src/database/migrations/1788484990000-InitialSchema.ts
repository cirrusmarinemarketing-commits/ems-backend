// Migration 0001: the full fresh-install platform schema.
//
// database/schema.sql (repo root) is the hand-authored, self-contained
// source of truth for the initial 15-schema / 78-table Cirrus platform
// database (see DATABASE_V3.md). Rather than transcribing it into
// TypeORM's builder API, this migration executes it verbatim so a brand
// new database created via `migration:run` is byte-for-byte the same
// schema that was hand-validated against schema.sql directly.
//
// Every schema change from this point forward ships as its own migration
// file — schema.sql itself is now frozen history, not something later
// migrations replay or re-edit.
import { readFileSync } from 'fs';
import { join } from 'path';
import { MigrationInterface, QueryRunner } from 'typeorm';

const SCHEMA_SQL_PATH = join(__dirname, '..', '..', '..', '..', '..', '..', 'database', 'schema.sql');

const PLATFORM_SCHEMAS = [
  'core',
  'crm',
  'projects',
  'hr',
  'operations',
  'assets',
  'fleet',
  'inventory',
  'procurement',
  'sales',
  'accounting',
  'documents',
  'automation',
  'performance',
  'portal',
];

export class InitialSchema1788484990000 implements MigrationInterface {
  name = 'InitialSchema1788484990000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const sql = readFileSync(SCHEMA_SQL_PATH, 'utf8');
    await queryRunner.query(sql);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const schema of PLATFORM_SCHEMAS) {
      await queryRunner.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    }
  }
}
