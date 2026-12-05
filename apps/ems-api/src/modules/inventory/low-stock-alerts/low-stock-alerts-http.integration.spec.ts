import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import type { AddressInfo } from 'net';
import { Client } from 'pg';

// claude_prompt.txt ("v235 -- Complete Verification, Error Correction &
// Integration Testing", Phase 3): boots the REAL AppModule -- the actual
// production module tree, not a minimal stand-in -- bound to an
// OS-assigned ephemeral loopback port, pointed at a disposable scratch
// database verified independently (via a raw pg connection, BEFORE any
// Nest/TypeORM code ever runs) to actually be the scratch database, never
// `cirrus_db`. SMTP_* environment variables are deliberately left UNSET,
// matching this project's own real .env today, to directly test this
// task's own Phase 3.1 claim ("no startup crash caused by missing SMTP
// configuration") against the real condition, not a synthetic one.
// DEVICE_RECEIVER_ENABLED is forced to 'false' so this unrelated module's
// own TCP listener never binds during this test process.
//
// Global `fetch` (Node 24) issues real HTTP requests through the actual
// NestJS pipeline (global prefix, ValidationPipe, PostgresExceptionFilter,
// guards) -- "do not rely exclusively on direct controller method calls."
// No new dependency was installed for this: NestFactory + global fetch +
// the already-present `@nestjs/jwt` JwtService are sufficient.
const SCRATCH_DB = process.env.DB_DATABASE;
const SKIP = !SCRATCH_DB || SCRATCH_DB === 'cirrus_db';

const FK = { companyId: '053fedf9-3d0d-49aa-b1aa-f7940edf16ca' };
const JWT_SECRET_FOR_THIS_TEST = 'v235-phase3-test-secret-not-used-anywhere-else';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let app: any;
let baseUrl: string;
let rawClient: Client;
let ownerUserId: string;
let ownerToken: string;
let noPermissionUserId: string;
let noPermissionToken: string;
let grantedRoleId: string;

async function createUser(): Promise<string> {
  const userId = randomUUID();
  await rawClient.query(`INSERT INTO core.users (id, name, company_id) VALUES ($1, 'v235 Phase3 HTTP Test User', $2)`, [userId, FK.companyId]);
  await rawClient.query(`INSERT INTO core.user_accounts (user_id, username, is_active) VALUES ($1, $2, true)`, [userId, `v235http_${userId.slice(0, 8)}`]);
  return userId;
}

before(async () => {
  if (SKIP) return;

  // Independent verification of the connection target BEFORE any
  // Nest/TypeORM/application code is ever invoked -- rule 6 of this
  // task's own Global Safety and Scope Rules.
  rawClient = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
  });
  await rawClient.connect();
  const { rows } = await rawClient.query('SELECT current_database()');
  if (rows[0].current_database === 'cirrus_db') {
    await rawClient.end();
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }

  // Deliberately NOT setting SMTP_HOST/PORT/SECURE/USER/PASSWORD/FROM --
  // this project's real .env has none of them either; this is the exact
  // condition Phase 3.1 asks to be proven safe, not simulated.
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  delete process.env.SMTP_SECURE;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASSWORD;
  delete process.env.SMTP_FROM;
  process.env.DEVICE_RECEIVER_ENABLED = 'false';
  process.env.JWT_SECRET = JWT_SECRET_FOR_THIS_TEST;

  // Imported only now, after the environment above is set and the target
  // database independently verified -- NestFactory.create() below reads
  // process.env at provider-construction time.
  const { NestFactory } = await import('@nestjs/core');
  const { ValidationPipe, BadRequestException } = await import('@nestjs/common');
  const { AppModule } = await import('../../../app.module');
  const { PostgresExceptionFilter } = await import('../../../common/filters/postgres-exception.filter');

  app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api/v1/ems');
  const defaultValidationExceptionFactory = new ValidationPipe().createExceptionFactory();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: async (errors: unknown) => {
        const defaultException = (await defaultValidationExceptionFactory(errors as never)) as { getResponse: () => { message: unknown } };
        const { message } = defaultException.getResponse();
        return new BadRequestException(message, { errorCode: 'VALIDATION_FAILED' });
      },
    }),
  );
  app.useGlobalFilters(new PostgresExceptionFilter());

  await app.listen(0, '127.0.0.1');
  const port = (app.getHttpServer().address() as AddressInfo).port;
  baseUrl = `http://127.0.0.1:${port}/api/v1/ems`;

  const { JwtService } = await import('@nestjs/jwt');
  const jwtService = new JwtService({ secret: JWT_SECRET_FOR_THIS_TEST });

  ownerUserId = await createUser();
  const testRoleName = `V235HttpTestRole_${randomUUID().slice(0, 8)}`;
  const [{ id: roleId }] = (
    await rawClient.query(
      `INSERT INTO core.roles (name, description, is_system_role) VALUES ($1, 'temporary test role for v235 Phase 3 HTTP spec', true) RETURNING id`,
      [testRoleName],
    )
  ).rows;
  grantedRoleId = roleId;
  const { rows: permRows } = await rawClient.query(`SELECT id FROM core.permissions WHERE code = 'inventory.alerts.manage'`);
  await rawClient.query(`INSERT INTO core.role_permissions (role_id, permission_id) VALUES ($1, $2)`, [grantedRoleId, permRows[0].id]);
  await rawClient.query(`INSERT INTO core.user_roles (user_id, role_id) VALUES ($1, $2)`, [ownerUserId, grantedRoleId]);
  ownerToken = await jwtService.signAsync({ sub: ownerUserId });

  noPermissionUserId = await createUser();
  noPermissionToken = await jwtService.signAsync({ sub: noPermissionUserId });
});

after(async () => {
  if (SKIP) return;
  if (app) await app.close();
  if (rawClient) {
    await rawClient.query(`DELETE FROM core.role_permissions WHERE role_id = $1`, [grantedRoleId]);
    await rawClient.query(`DELETE FROM core.user_roles WHERE role_id = $1`, [grantedRoleId]);
    await rawClient.end();
  }
});

test('Phase 3.1: the real AppModule boots successfully with LowStockAlertsModule registered and no SMTP configuration present', { skip: SKIP }, () => {
  // Reaching this line at all (after `before()` completed without
  // throwing) is the proof: app.listen() succeeded, meaning
  // LowStockAlertsModule's provider tree -- including the SMTP
  // transporter factory -- was constructed without an unhandled
  // exception despite SMTP_HOST/PORT/USER/PASSWORD/FROM all being unset.
  assert.ok(app, 'the application must have booted');
  assert.ok(baseUrl.length > 0);
});

test('GET /inventory/low-stock-alerts/recipients: no Authorization header returns 401', { skip: SKIP }, async () => {
  const res = await fetch(`${baseUrl}/inventory/low-stock-alerts/recipients`);
  assert.equal(res.status, 401);
});

test('GET /inventory/low-stock-alerts/recipients: a valid token without inventory.alerts.manage returns 403', { skip: SKIP }, async () => {
  const res = await fetch(`${baseUrl}/inventory/low-stock-alerts/recipients`, { headers: { Authorization: `Bearer ${noPermissionToken}` } });
  assert.equal(res.status, 403);
});

test('GET /inventory/low-stock-alerts/recipients: a valid token WITH inventory.alerts.manage succeeds (200)', { skip: SKIP }, async () => {
  const res = await fetch(`${baseUrl}/inventory/low-stock-alerts/recipients`, { headers: { Authorization: `Bearer ${ownerToken}` } });
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(await res.json()));
});

test('POST /inventory/low-stock-alerts/recipients: creates a recipient through the real HTTP pipeline, persisted to the database', { skip: SKIP }, async () => {
  const email = `http-create-${randomUUID()}@example.com`;
  const res = await fetch(`${baseUrl}/inventory/low-stock-alerts/recipients`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  assert.equal(res.status, 201);
  const body = (await res.json()) as { id: string; email: string; isActive: boolean };
  assert.equal(body.email, email);
  assert.equal(body.isActive, true);

  const { rows } = await rawClient.query(`SELECT email FROM inventory.low_stock_alert_recipients WHERE id = $1`, [body.id]);
  assert.equal(rows[0].email, email, 'the real HTTP request must have actually persisted the row');
});

test('POST /inventory/low-stock-alerts/recipients: a malformed email is rejected with 400 by the real global ValidationPipe', { skip: SKIP }, async () => {
  const res = await fetch(`${baseUrl}/inventory/low-stock-alerts/recipients`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email' }),
  });
  assert.equal(res.status, 400);
});

test('POST /inventory/low-stock-alerts/recipients: a case-insensitive duplicate returns 409 through the real pipeline', { skip: SKIP }, async () => {
  const email = `http-dup-${randomUUID()}@example.com`;
  const first = await fetch(`${baseUrl}/inventory/low-stock-alerts/recipients`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  assert.equal(first.status, 201);

  const second = await fetch(`${baseUrl}/inventory/low-stock-alerts/recipients`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.toUpperCase() }),
  });
  assert.equal(second.status, 409);
});

test('PATCH /inventory/low-stock-alerts/recipients/:id: a nonexistent id returns 404 through the real pipeline', { skip: SKIP }, async () => {
  const res = await fetch(`${baseUrl}/inventory/low-stock-alerts/recipients/${randomUUID()}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ isActive: false }),
  });
  assert.equal(res.status, 404);
});

test('GET /inventory/low-stock-alerts/settings and PATCH /settings round-trip through the real HTTP pipeline', { skip: SKIP }, async () => {
  const getRes = await fetch(`${baseUrl}/inventory/low-stock-alerts/settings`, { headers: { Authorization: `Bearer ${ownerToken}` } });
  assert.equal(getRes.status, 200);

  const patchRes = await fetch(`${baseUrl}/inventory/low-stock-alerts/settings`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ isEnabled: false, intervalValue: 2, intervalUnit: 'hour' }),
  });
  assert.equal(patchRes.status, 200);
  const body = (await patchRes.json()) as { intervalValue: number; intervalUnit: string; updatedBy: string };
  assert.equal(body.intervalValue, 2);
  assert.equal(body.intervalUnit, 'hour');
  assert.equal(body.updatedBy, ownerUserId, 'updatedBy must come from the authenticated token, never the request body');
});

test('PATCH /settings: an invalid interval unit is rejected 400 by the real ValidationPipe', { skip: SKIP }, async () => {
  const res = await fetch(`${baseUrl}/inventory/low-stock-alerts/settings`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ intervalUnit: 'week' }),
  });
  assert.equal(res.status, 400);
});

// claude_prompt.txt ("v235-R4 -- Thailand Timezone Consistency Fix"):
// the DTO-level `timezone` guard (dto/update-settings.dto.ts) was tested
// directly against class-validator in recipient.dto.spec.ts, but that
// alone does not prove the real global ValidationPipe -- with its own
// `whitelist`/`forbidNonWhitelisted`/`transform` configuration --
// actually rejects it through an HTTP request. This exact blind spot
// (a direct-call test passing while real HTTP behavior differs) is what
// let the Phase-2 "POST /send returns 201 not 200" defect slip past 62
// direct-call tests earlier in this same v235 effort; it is closed here
// for this new field the same way it was closed there.
test('PATCH /settings: an unsupported timezone value is rejected 400 by the real ValidationPipe, not silently accepted', { skip: SKIP }, async () => {
  const res = await fetch(`${baseUrl}/inventory/low-stock-alerts/settings`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ timezone: 'America/New_York' }),
  });
  assert.equal(res.status, 400);
});

test('GET /inventory/low-stock-alerts/items returns 200 through the real pipeline', { skip: SKIP }, async () => {
  const res = await fetch(`${baseUrl}/inventory/low-stock-alerts/items`, { headers: { Authorization: `Bearer ${ownerToken}` } });
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(await res.json()));
});

test('GET /inventory/low-stock-alerts/logs: pagination query params are parsed correctly by the real HTTP pipeline', { skip: SKIP }, async () => {
  const res = await fetch(`${baseUrl}/inventory/low-stock-alerts/logs?page=1&limit=5`, { headers: { Authorization: `Bearer ${ownerToken}` } });
  assert.equal(res.status, 200);
  const body = (await res.json()) as { pagination: { page: number; limit: number } };
  assert.equal(body.pagination.page, 1);
  assert.equal(body.pagination.limit, 5);
});

test('GET /inventory/low-stock-alerts/status returns 200 through the real pipeline, with no SMTP credential anywhere in the response', { skip: SKIP }, async () => {
  const res = await fetch(`${baseUrl}/inventory/low-stock-alerts/status`, { headers: { Authorization: `Bearer ${ownerToken}` } });
  assert.equal(res.status, 200);
  const text = await res.text();
  for (const secret of ['SMTP_PASSWORD', 'smtpPassword', JWT_SECRET_FOR_THIS_TEST]) {
    assert.ok(!text.includes(secret), `response must never contain ${secret}`);
  }
});

test('POST /inventory/low-stock-alerts/send: a manual send is reachable through the real pipeline and returns the documented summary shape', { skip: SKIP }, async () => {
  const res = await fetch(`${baseUrl}/inventory/low-stock-alerts/send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(res.status, 200);
  const body = (await res.json()) as { totalRecipients: number; successfulDeliveries: number; failedDeliveries: number; reportGenerationStatus: string };
  assert.ok(typeof body.totalRecipients === 'number');
  assert.ok(typeof body.successfulDeliveries === 'number');
  assert.ok(typeof body.failedDeliveries === 'number');
  assert.ok(['success', 'failed'].includes(body.reportGenerationStatus));
  // No real recipient was configured as active by this spec, so every
  // active recipient's send attempt (if any exist from other test runs on
  // this shared scratch DB) would hit the stub SMTP transporter (no SMTP_*
  // configured) and correctly fail, never silently succeed.
});

test('an expired/garbage token is rejected with 401, not 500, through the real pipeline', { skip: SKIP }, async () => {
  const res = await fetch(`${baseUrl}/inventory/low-stock-alerts/recipients`, { headers: { Authorization: 'Bearer not-a-real-jwt' } });
  assert.equal(res.status, 401);
});
