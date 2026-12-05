import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { ForbiddenException } from '@nestjs/common';
import { PermissionsService } from '../../auth/permissions.service';

// claude_prompt.txt ("v235", "§9 Testing Requirements", "Authorization" /
// "§2 Permission"): confirms, against a real scratch database, that
// 'inventory.alerts.manage' (1) is granted to NO role by the migration
// itself, (2) correctly rejects a caller who does not hold it (the
// existing PermissionGuard/PermissionsService mechanism, unmodified by
// this task), and (3) correctly allows a caller once a role IS granted
// it through the existing RBAC tables -- the grant itself is set up by
// this test as a stand-in for "a human later grants this role through
// the existing role-management flow," never by this task's own
// migration.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

const FK = { companyId: '053fedf9-3d0d-49aa-b1aa-f7940edf16ca' };

let dataSource: DataSource;
let permissionsService: PermissionsService;

async function createUserWithRole(roleId: string | null): Promise<string> {
  const userId = randomUUID();
  await dataSource.query(`INSERT INTO core.users (id, name, company_id) VALUES ($1, 'Alerts Auth Test User', $2)`, [userId, FK.companyId]);
  await dataSource.query(`INSERT INTO core.user_accounts (user_id, username) VALUES ($1, $2)`, [userId, `alerts_auth_${userId.slice(0, 8)}`]);
  if (roleId) {
    await dataSource.query(`INSERT INTO core.user_roles (user_id, role_id) VALUES ($1, $2)`, [userId, roleId]);
  }
  return userId;
}

before(async () => {
  if (SKIP) return;
  dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
  permissionsService = new PermissionsService(dataSource);
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

test('migration-level guarantee: inventory.alerts.manage is granted to zero roles out of the box', { skip: SKIP }, async () => {
  const grants = await dataSource.query(`
    SELECT r.name FROM core.role_permissions rp
    JOIN core.permissions p ON p.id = rp.permission_id
    JOIN core.roles r ON r.id = rp.role_id
    WHERE p.code = 'inventory.alerts.manage'
  `);
  assert.equal(grants.length, 0, 'no role should hold this permission until a human explicitly grants it');
});

test('a user with no role at all is rejected with ForbiddenException', { skip: SKIP }, async () => {
  const userId = await createUserWithRole(null);
  await assert.rejects(
    () => permissionsService.assertPermission(userId, 'inventory.alerts.manage'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      return true;
    },
  );
});

test('a user holding a role WITHOUT the permission (e.g. Staff, before any grant) is rejected', { skip: SKIP }, async () => {
  const [{ id: staffRoleId }] = await dataSource.query(`SELECT id FROM core.roles WHERE name = 'Staff'`);
  const userId = await createUserWithRole(staffRoleId);
  await assert.rejects(
    () => permissionsService.assertPermission(userId, 'inventory.alerts.manage'),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      return true;
    },
  );
});

test('once a role is granted the permission through the existing RBAC tables, a holder of that role is allowed', { skip: SKIP }, async () => {
  // Stands in for "a human grants this role the permission via the
  // existing role-management flow" -- never performed by this task's own
  // migration, only by this test, to prove the guard mechanism itself
  // works once that administrative step happens.
  const testRoleName = `AlertsTestRole_${randomUUID().slice(0, 8)}`;
  // is_system_role = true, no department_id -- core.validate_user_role_department()
  // requires a NULL department on BOTH sides for a system role (and this
  // test's own synthetic user also has no department_id), avoiding the
  // separate "Custom Role must belong to a Department" constraint that a
  // non-system role would otherwise trigger here.
  const [{ id: roleId }] = await dataSource.query(
    `INSERT INTO core.roles (name, description, is_system_role) VALUES ($1, 'temporary test role for v235 authorization spec', true) RETURNING id`,
    [testRoleName],
  );
  const [{ id: permissionId }] = await dataSource.query(`SELECT id FROM core.permissions WHERE code = 'inventory.alerts.manage'`);
  await dataSource.query(`INSERT INTO core.role_permissions (role_id, permission_id) VALUES ($1, $2)`, [roleId, permissionId]);

  const userId = await createUserWithRole(roleId);
  await assert.doesNotReject(() => permissionsService.assertPermission(userId, 'inventory.alerts.manage'));

  // Cleanup: remove the test-only grant/assignment this test itself
  // created. The role row itself is a system role (core.roles' own
  // prevent_role_delete() trigger blocks deleting any system role, by
  // design) -- left behind harmlessly in this disposable scratch
  // database rather than fought; it references no other real data and
  // the whole database is dropped after this round regardless.
  await dataSource.query(`DELETE FROM core.role_permissions WHERE role_id = $1`, [roleId]);
  await dataSource.query(`DELETE FROM core.user_roles WHERE role_id = $1`, [roleId]);
});
