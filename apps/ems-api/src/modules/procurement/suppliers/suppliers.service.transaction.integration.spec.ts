import 'dotenv/config';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { Client } from 'pg';
import { DataSource, Repository } from 'typeorm';
import { ConflictException } from '@nestjs/common';
import { readFileSync } from 'fs';
import { SupplierService } from './suppliers.service';
import { Supplier } from './entities/supplier.entity';
import { SupplierBankAccount } from './entities/supplier-bank-account.entity';
import { SupplierBrand } from './entities/supplier-brand.entity';
import { Brand } from '../../inventory/brands/entities/brand.entity';

// claude_prompt.txt ("Implement Supplier Create and Update APIs"), test
// requirement 8 ("Transaction rollback when a related record fails"):
// suppliers.service.spec.ts's plain in-memory fakes have no commit/rollback
// semantics at all (deliberately -- see that file's own header comment),
// so they cannot prove a real Postgres transaction actually rolls back on
// a failure partway through. This file proves it for real: a disposable,
// uniquely-named scratch Postgres database (created here, dropped in
// after() no matter how the run ends, per the project's own standing rule
// -- never cirrus_db), with SupplierService's real queryRunner/transaction
// code running against a REAL TypeORM DataSource connected to it. Same
// technique as app-attendance.service.transaction.integration.spec.ts.
//
// The scratch schema is a hand-reduced subset of the real procurement/
// inventory tables -- exact column types/constraints SupplierService
// actually reads or writes -- PLUS the two new tables from this task's own
// 20261215_supplier_schema.sql, loaded here verbatim (the same file
// already sanity-checked standalone before any TypeScript was written for
// this task -- see the Final Report).

const SCRATCH_DB = `cirrus_test_suppliers_${randomUUID().replace(/-/g, '').slice(0, 12)}`;

const connectionBase = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
};

let dataSource: DataSource;
let supplierRepo: Repository<Supplier>;
let service: SupplierService;

function makeService() {
  return new SupplierService(supplierRepo, dataSource);
}

before(async () => {
  const admin = new Client({ ...connectionBase, database: process.env.DB_DATABASE });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${SCRATCH_DB}"`);
  } finally {
    await admin.end();
  }

  const schema = new Client({ ...connectionBase, database: SCRATCH_DB });
  await schema.connect();
  try {
    await schema.query(`
      CREATE EXTENSION IF NOT EXISTS pgcrypto;
      CREATE SCHEMA procurement;
      CREATE SCHEMA inventory;

      CREATE TYPE procurement.supplier_status AS ENUM ('active', 'inactive');

      CREATE TABLE procurement.suppliers (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text NOT NULL,
        contact_name text,
        email text,
        phone text,
        website text,
        address text,
        city text,
        country text,
        category text,
        status procurement.supplier_status NOT NULL DEFAULT 'active',
        tax_id text,
        payment_terms text,
        rating numeric(2, 1),
        notes text,
        abbreviation text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        created_by uuid NOT NULL
      );

      CREATE TABLE inventory.brands (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text NOT NULL,
        abbreviation text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        created_by uuid
      );
    `);

    // The exact migration SQL this task ships (1796199000000-
    // SupplierBankAccountsAndBrands.ts), loaded verbatim from the task's
    // own source file rather than retyped, so this test exercises the
    // literal constraints that file creates.
    const supplierSchemaSql = readFileSync('C:\\Users\\PC\\Downloads\\20261215_supplier_schema.sql', 'utf8');
    await schema.query(supplierSchemaSql);
  } finally {
    await schema.end();
  }

  dataSource = new DataSource({
    type: 'postgres',
    host: connectionBase.host,
    port: connectionBase.port,
    username: connectionBase.user,
    password: connectionBase.password,
    database: SCRATCH_DB,
    entities: [Supplier, SupplierBankAccount, SupplierBrand, Brand],
    synchronize: false,
  });
  await dataSource.initialize();
  supplierRepo = dataSource.getRepository(Supplier);
  service = makeService();
});

after(async () => {
  try {
    await dataSource?.destroy();
  } catch {
    // ignored -- cleanup below must still run
  }
  const admin = new Client({ ...connectionBase, database: process.env.DB_DATABASE });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS "${SCRATCH_DB}"`);
  } finally {
    await admin.end();
  }
});

test('create(): a duplicate brandId violates the real UNIQUE constraint partway through -- the whole transaction, including the already-inserted supplier row, rolls back', async () => {
  const brand = await dataSource.getRepository(Brand).save({ name: 'Brand X', abbreviation: 'BX' });

  await assert.rejects(
    () =>
      service.create({
        name: 'RollbackCo',
        createdBy: randomUUID(),
        // Passes assertBrandIdsExist (the brand genuinely exists) but the
        // second insert of the same (supplier_id, brand_id) pair violates
        // uq_supplier_brands_supplier_brand for real.
        brandIds: [brand.id, brand.id],
      } as never),
    ConflictException,
  );

  const supplierRows = await dataSource.query(`SELECT id FROM procurement.suppliers WHERE name = 'RollbackCo'`);
  assert.equal(supplierRows.length, 0, 'the supplier row inserted earlier in the same transaction must not survive the rollback');

  const linkRows = await dataSource.query(`SELECT id FROM procurement.supplier_brands WHERE brand_id = $1`, [brand.id]);
  assert.equal(linkRows.length, 0, 'no supplier_brands row should have been left committed either');
});

test('update(): the same duplicate-brandId failure rolls back and leaves the existing supplier/links completely untouched', async () => {
  const brandA = await dataSource.getRepository(Brand).save({ name: 'Brand A', abbreviation: 'BA' });
  const brandB = await dataSource.getRepository(Brand).save({ name: 'Brand B', abbreviation: 'BB' });
  const created = await service.create({
    name: 'StableCo',
    createdBy: randomUUID(),
    brandIds: [brandA.id],
  } as never);

  await assert.rejects(
    () =>
      service.update(created.id, {
        name: 'Should Not Apply',
        brandIds: [brandB.id, brandB.id],
      } as never),
    ConflictException,
  );

  const supplierRow = await dataSource.query(`SELECT name FROM procurement.suppliers WHERE id = $1`, [created.id]);
  assert.equal(supplierRow[0].name, 'StableCo', 'the name change must not have applied once the transaction rolled back');

  const links = await dataSource.query(`SELECT brand_id FROM procurement.supplier_brands WHERE supplier_id = $1`, [created.id]);
  assert.deepEqual(
    links.map((r: { brand_id: string }) => r.brand_id),
    [brandA.id],
    'the pre-existing brandA link must survive untouched -- brandB was never actually committed',
  );
});
