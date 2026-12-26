import { MigrationInterface, QueryRunner } from 'typeorm';

// Creates the system account "lawrence.leow" (Lawrence Leow) with the system role Owner, and gives the
// Owner role every permission the Admin role has (Owner had 5 fewer: inventory.alerts.manage, sales.approve,
// sales.fulfill, sales.payment, sales.revise -- the migrations that added permissions only granted them to
// roles already holding every permission, which Owner did not).
// The account is a pure system account (no department, no employee row, company CIRRUS MARINE CO., LTD.),
// has no password yet (set it in EMS User Access) and no email. The system has no permission hierarchy above
// Admin: Owner and Admin hold the same permissions and may change each other's password.
export class CreateOwnerLawrenceLeow1796223000000 implements MigrationInterface {
  name = 'CreateOwnerLawrenceLeow1796223000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DO $$
DECLARE
    v_user    uuid;
    v_owner   uuid;
    v_admin   uuid;
    v_company uuid;
    v_by      uuid;
BEGIN
    IF EXISTS (SELECT 1 FROM core.user_accounts WHERE lower(username) = 'lawrence.leow') THEN
        RAISE EXCEPTION 'Username "lawrence.leow" already exists';
    END IF;
    SELECT id INTO v_owner FROM core.roles WHERE name = 'Owner' AND is_system_role;
    SELECT id INTO v_admin FROM core.roles WHERE name = 'Admin' AND is_system_role;
    IF v_owner IS NULL OR v_admin IS NULL THEN
        RAISE EXCEPTION 'System roles Owner and Admin must exist';
    END IF;
    SELECT id INTO v_company FROM core.companies WHERE code = 'CM';
    IF v_company IS NULL THEN
        RAISE EXCEPTION 'Company with code CM (CIRRUS MARINE CO., LTD.) not found';
    END IF;
    SELECT user_id INTO v_by FROM core.user_accounts WHERE lower(username) = 'admin';

    INSERT INTO core.users (name, department_id, company_id)
    VALUES ('Lawrence Leow', NULL, v_company) RETURNING id INTO v_user;

    INSERT INTO core.user_accounts (user_id, username, password_hash, is_active, access_scope)
    VALUES (v_user, 'lawrence.leow', NULL, true, 'hybrid');

    INSERT INTO core.user_profiles (user_id, first_name, last_name)
    VALUES (v_user, 'Lawrence', 'Leow');

    INSERT INTO core.user_roles (user_id, role_id, assigned_by) VALUES (v_user, v_owner, v_by);

    INSERT INTO core.role_permissions (role_id, permission_id)
    SELECT v_owner, rp.permission_id
    FROM core.role_permissions rp
    WHERE rp.role_id = v_admin
      AND NOT EXISTS (SELECT 1 FROM core.role_permissions o WHERE o.role_id = v_owner AND o.permission_id = rp.permission_id);
END $$;
`);
  }

  // Removes the account and takes the 5 permissions listed above back from Owner.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DO $$
DECLARE
    v_user uuid;
BEGIN
    SELECT user_id INTO v_user FROM core.user_accounts WHERE lower(username) = 'lawrence.leow';
    IF v_user IS NOT NULL THEN
        DELETE FROM core.user_roles WHERE user_id = v_user;
        DELETE FROM core.user_profiles WHERE user_id = v_user;
        DELETE FROM core.user_accounts WHERE user_id = v_user;
        DELETE FROM core.users WHERE id = v_user;
    END IF;
    DELETE FROM core.role_permissions
    WHERE role_id = (SELECT id FROM core.roles WHERE name = 'Owner' AND is_system_role)
      AND permission_id IN (SELECT id FROM core.permissions
                            WHERE code IN ('inventory.alerts.manage', 'sales.approve', 'sales.fulfill', 'sales.payment', 'sales.revise'));
END $$;
`);
  }
}
