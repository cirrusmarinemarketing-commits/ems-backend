import { MigrationInterface, QueryRunner } from 'typeorm';

// Payment status (unpaid / deposit_paid / paid_in_full) and work status (in_progress / completed / cancelled) for accepted
// quotations, plus permissions sales.payment and sales.fulfill. Spec: quotations/PAYMENT_WORK_STATUS_SPEC.md
export class QuotationPaymentWorkStatus1796221000000 implements MigrationInterface {
  name = 'QuotationPaymentWorkStatus1796221000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
ALTER TABLE sales.quotations
    ADD COLUMN payment_status text,
    ADD COLUMN payment_status_updated_at timestamptz,
    ADD COLUMN payment_status_updated_by uuid REFERENCES core.users(id) ON DELETE SET NULL,
    ADD COLUMN work_status text,
    ADD COLUMN work_status_updated_at timestamptz,
    ADD COLUMN work_status_updated_by uuid REFERENCES core.users(id) ON DELETE SET NULL,
    ADD COLUMN cancel_reason text;

-- Existing accepted quotations start as unpaid / in progress; the updated_at trigger is paused so their last-updated time is kept
ALTER TABLE sales.quotations DISABLE TRIGGER trg_sales_quotations_set_updated_at;
UPDATE sales.quotations
   SET payment_status = 'unpaid',
       work_status = 'in_progress',
       payment_status_updated_at = COALESCE(accepted_at, updated_at),
       work_status_updated_at = COALESCE(accepted_at, updated_at)
 WHERE status = 'accepted';
ALTER TABLE sales.quotations ENABLE TRIGGER trg_sales_quotations_set_updated_at;

ALTER TABLE sales.quotations
    ADD CONSTRAINT chk_quotations_payment_status
        CHECK (payment_status IS NULL OR payment_status IN ('unpaid', 'deposit_paid', 'paid_in_full')),
    ADD CONSTRAINT chk_quotations_work_status
        CHECK (work_status IS NULL OR work_status IN ('in_progress', 'completed', 'cancelled')),
    ADD CONSTRAINT chk_quotations_accepted_has_statuses
        CHECK (
            (status = 'accepted' AND payment_status IS NOT NULL AND work_status IS NOT NULL)
            OR (status <> 'accepted' AND payment_status IS NULL AND work_status IS NULL)
        ),
    ADD CONSTRAINT chk_quotations_completed_paid
        CHECK (work_status IS DISTINCT FROM 'completed' OR payment_status = 'paid_in_full'),
    ADD CONSTRAINT chk_quotations_cancel_reason
        CHECK (
            (work_status = 'cancelled' AND btrim(COALESCE(cancel_reason, '')) <> '' AND char_length(cancel_reason) <= 500)
            OR (work_status IS DISTINCT FROM 'cancelled' AND cancel_reason IS NULL)
        );

INSERT INTO core.permissions (module_id, action, code, description, domain)
SELECT m.id, v.action::core.permission_action, v.code, v.description, 'office'
FROM core.modules m
CROSS JOIN (VALUES
    ('payment', 'sales.payment', 'Payment status — Sales'),
    ('fulfill', 'sales.fulfill', 'Complete / cancel job — Sales')
) AS v(action, code, description)
WHERE m.code = 'sales'
  AND NOT EXISTS (SELECT 1 FROM core.permissions p WHERE p.code = v.code);

-- Granted to every role that already holds all other permissions (admin), found dynamically like add_sales_reports_permission.sql
INSERT INTO core.role_permissions (role_id, permission_id)
SELECT full_roles.role_id, p.id
FROM core.permissions p
CROSS JOIN (
    SELECT rp.role_id
    FROM core.role_permissions rp
    JOIN core.permissions p2 ON p2.id = rp.permission_id
    WHERE p2.code NOT IN ('sales.payment', 'sales.fulfill')
    GROUP BY rp.role_id
    HAVING COUNT(*) = (SELECT COUNT(*) FROM core.permissions WHERE code NOT IN ('sales.payment', 'sales.fulfill'))
) AS full_roles
WHERE p.code IN ('sales.payment', 'sales.fulfill')
  AND NOT EXISTS (
      SELECT 1 FROM core.role_permissions rp2
      WHERE rp2.role_id = full_roles.role_id AND rp2.permission_id = p.id
  );
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DELETE FROM core.role_permissions
 WHERE permission_id IN (SELECT id FROM core.permissions WHERE code IN ('sales.payment', 'sales.fulfill'));
DELETE FROM core.permissions WHERE code IN ('sales.payment', 'sales.fulfill');

ALTER TABLE sales.quotations
    DROP CONSTRAINT IF EXISTS chk_quotations_cancel_reason,
    DROP CONSTRAINT IF EXISTS chk_quotations_completed_paid,
    DROP CONSTRAINT IF EXISTS chk_quotations_accepted_has_statuses,
    DROP CONSTRAINT IF EXISTS chk_quotations_work_status,
    DROP CONSTRAINT IF EXISTS chk_quotations_payment_status,
    DROP COLUMN IF EXISTS cancel_reason,
    DROP COLUMN IF EXISTS work_status_updated_by,
    DROP COLUMN IF EXISTS work_status_updated_at,
    DROP COLUMN IF EXISTS work_status,
    DROP COLUMN IF EXISTS payment_status_updated_by,
    DROP COLUMN IF EXISTS payment_status_updated_at,
    DROP COLUMN IF EXISTS payment_status;
`);
  }
}
