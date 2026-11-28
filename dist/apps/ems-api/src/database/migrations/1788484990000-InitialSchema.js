"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InitialSchema1788484990000 = void 0;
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
const fs_1 = require("fs");
const path_1 = require("path");
const SCHEMA_SQL_PATH = (0, path_1.join)(__dirname, '..', '..', '..', '..', '..', '..', 'database', 'schema.sql');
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
class InitialSchema1788484990000 {
    constructor() {
        this.name = 'InitialSchema1788484990000';
    }
    async up(queryRunner) {
        const sql = (0, fs_1.readFileSync)(SCHEMA_SQL_PATH, 'utf8');
        await queryRunner.query(sql);
    }
    async down(queryRunner) {
        for (const schema of PLATFORM_SCHEMAS) {
            await queryRunner.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
        }
    }
}
exports.InitialSchema1788484990000 = InitialSchema1788484990000;
