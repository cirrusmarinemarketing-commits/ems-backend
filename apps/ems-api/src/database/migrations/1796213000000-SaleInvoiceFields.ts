import { MigrationInterface, QueryRunner } from 'typeorm';

// Adds invoice data to inventory.sales so the Stock sale + Stock Request flow is the single flow; stock_invoices is left untouched.
// Only inventory.* objects are created, so it runs the same on a DB with or without migrations 1796211/1796212.
// down() restores inventory.sales_on_status_change() byte-for-byte from the pre-change definition.
export class SaleInvoiceFields1796213000000 implements MigrationInterface {
  name = 'SaleInvoiceFields1796213000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Header and line columns.
    await queryRunner.query(`
ALTER TABLE inventory.sales
    ADD COLUMN company_id uuid REFERENCES core.companies(id),
    ADD COLUMN invoice_no text,
    ADD COLUMN credit_days integer NOT NULL DEFAULT 0,
    ADD COLUMN discount_percent numeric(5,2),
    ADD CONSTRAINT chk_sales_credit_days CHECK (credit_days >= 0),
    ADD CONSTRAINT chk_sales_discount_percent CHECK (discount_percent IS NULL OR (discount_percent >= 0 AND discount_percent <= 100));
CREATE UNIQUE INDEX idx_sales_invoice_no ON inventory.sales (invoice_no);
ALTER TABLE inventory.sale_lines
    ADD COLUMN discount_percent numeric(5,2),
    ADD CONSTRAINT chk_sale_lines_discount_percent CHECK (discount_percent IS NULL OR (discount_percent >= 0 AND discount_percent <= 100));
`);

    // Invoice number: IJ + company letter + DDMMYYYY + 2-digit counter per company and month (Asia/Bangkok), plain digits from 100.
    await queryRunner.query(`
CREATE TABLE inventory.sale_invoice_no_counters (
    company_letter char(1) NOT NULL,
    year_month     char(6) NOT NULL,
    next_seq       integer NOT NULL DEFAULT 1,
    PRIMARY KEY (company_letter, year_month)
);

CREATE FUNCTION inventory.sales_generate_invoice_no() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_letter char(1);
    v_date   date;
    v_ym     char(6);
    v_seq    integer;
BEGIN
    SELECT barcode_letter INTO v_letter FROM core.companies WHERE id = NEW.company_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Company % not found; cannot generate invoice number', NEW.company_id;
    END IF;
    v_date := (now() AT TIME ZONE 'Asia/Bangkok')::date;
    v_ym := to_char(v_date, 'YYYYMM');
    INSERT INTO inventory.sale_invoice_no_counters AS c (company_letter, year_month, next_seq)
    VALUES (v_letter, v_ym, 1)
    ON CONFLICT (company_letter, year_month) DO UPDATE SET next_seq = c.next_seq + 1
    RETURNING next_seq INTO v_seq;
    NEW.invoice_no := 'IJ' || v_letter || to_char(v_date, 'DDMMYYYY') ||
        (CASE WHEN v_seq < 100 THEN lpad(v_seq::text, 2, '0') ELSE v_seq::text END);
    RETURN NEW;
END $$;

CREATE TRIGGER trg_sales_generate_invoice_no
    BEFORE INSERT ON inventory.sales
    FOR EACH ROW WHEN (NEW.company_id IS NOT NULL AND NEW.invoice_no IS NULL)
    EXECUTE FUNCTION inventory.sales_generate_invoice_no();

CREATE FUNCTION inventory.sales_lock_invoice_identity() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.invoice_no IS NOT NULL AND (NEW.invoice_no IS DISTINCT FROM OLD.invoice_no OR NEW.company_id IS DISTINCT FROM OLD.company_id) THEN
        RAISE EXCEPTION 'The invoice number and company of sale % cannot be changed', OLD.id;
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER trg_sales_lock_invoice_identity
    BEFORE UPDATE OF company_id, invoice_no ON inventory.sales
    FOR EACH ROW EXECUTE FUNCTION inventory.sales_lock_invoice_identity();
`);

    // Totals computed in the database: total discount wins over line discounts, 3% card fee on the net total.
    await queryRunner.query(`
CREATE VIEW inventory.v_sale_line_totals AS
SELECT t.sale_line_id, t.sale_id, t.line_gross, t.line_discount_amount,
       t.line_gross - t.line_discount_amount AS line_net
FROM (
    SELECT sl.id AS sale_line_id, sl.sale_id, sl.line_total AS line_gross,
           CASE WHEN COALESCE(s.discount_percent, 0) > 0 THEN 0.00
                ELSE round(sl.line_total * COALESCE(sl.discount_percent, 0) / 100, 2) END AS line_discount_amount
    FROM inventory.sale_lines sl
    JOIN inventory.sales s ON s.id = sl.sale_id
) t;

CREATE VIEW inventory.v_sale_totals AS
SELECT e.sale_id, e.lines_subtotal, e.discount_amount, e.net_total, e.card_fee_amount,
       e.net_total + e.card_fee_amount AS grand_total
FROM (
    SELECT d.sale_id, d.lines_subtotal, d.discount_amount, d.net_total,
           CASE WHEN d.payment_method IN ('credit', 'credit_card') THEN round(d.net_total * 3 / 100, 2) ELSE 0.00 END AS card_fee_amount
    FROM (
        SELECT s.id AS sale_id, s.payment_method, a.lines_subtotal, a.discount_amount,
               a.lines_subtotal - a.discount_amount AS net_total
        FROM inventory.sales s
        CROSS JOIN LATERAL (
            SELECT COALESCE(sum(lt.line_gross), 0.00) AS lines_subtotal,
                   CASE WHEN COALESCE(s.discount_percent, 0) > 0
                        THEN round(COALESCE(sum(lt.line_gross), 0.00) * s.discount_percent / 100, 2)
                        ELSE COALESCE(sum(lt.line_discount_amount), 0.00) END AS discount_amount
            FROM inventory.v_sale_line_totals lt
            WHERE lt.sale_id = s.id
        ) a
    ) d
) e;
`);

    // Cost per lot, rejection log and delivery record.
    await queryRunner.query(`
CREATE TABLE inventory.sale_line_costs (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_line_id uuid NOT NULL REFERENCES inventory.sale_lines(id) ON DELETE RESTRICT,
    lot_id       uuid NOT NULL REFERENCES inventory.lots(id) ON DELETE RESTRICT,
    quantity     numeric(12,3) NOT NULL CHECK (quantity > 0),
    unit_cost    numeric(14,2) NOT NULL CHECK (unit_cost >= 0),
    created_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (sale_line_id, lot_id)
);

CREATE TABLE inventory.sale_rejections (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_id     uuid NOT NULL REFERENCES inventory.sales(id) ON DELETE RESTRICT,
    remark      text NOT NULL CHECK (btrim(remark) <> ''),
    rejected_by uuid NOT NULL REFERENCES core.users(id),
    rejected_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_sale_rejections_sale ON inventory.sale_rejections (sale_id);

CREATE TABLE inventory.sale_deliveries (
    sale_id      uuid PRIMARY KEY REFERENCES inventory.sales(id) ON DELETE RESTRICT,
    delivered_by uuid NOT NULL REFERENCES core.users(id),
    delivered_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION inventory.sale_records_reject_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END $$;

CREATE TRIGGER trg_sale_line_costs_append_only BEFORE UPDATE OR DELETE ON inventory.sale_line_costs
    FOR EACH ROW EXECUTE FUNCTION inventory.sale_records_reject_mutation();
CREATE TRIGGER trg_sale_rejections_append_only BEFORE UPDATE OR DELETE ON inventory.sale_rejections
    FOR EACH ROW EXECUTE FUNCTION inventory.sale_records_reject_mutation();
CREATE TRIGGER trg_sale_deliveries_append_only BEFORE UPDATE OR DELETE ON inventory.sale_deliveries
    FOR EACH ROW EXECUTE FUNCTION inventory.sale_records_reject_mutation();

CREATE FUNCTION inventory.sale_deliveries_check_approved() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF (SELECT status FROM inventory.sales WHERE id = NEW.sale_id) IS DISTINCT FROM 'approved' THEN
        RAISE EXCEPTION 'Only an approved sale can be delivered';
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER trg_sale_deliveries_check_approved BEFORE INSERT ON inventory.sale_deliveries
    FOR EACH ROW EXECUTE FUNCTION inventory.sale_deliveries_check_approved();
`);

    // Stock posting function now also snapshots the cost per lot just before the reservations are consumed.
    await queryRunner.query(`
CREATE OR REPLACE FUNCTION inventory.sales_on_status_change() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
      DECLARE
        v_res record;
      BEGIN
        IF NEW.status = OLD.status THEN
          RETURN NEW;
        END IF;

        IF NEW.status = 'approved' THEN
          IF now() > OLD.expires_at THEN
            RAISE EXCEPTION 'Cannot approve a sale after its 24-hour expiry';
          END IF;

          INSERT INTO inventory.sale_line_costs (sale_line_id, lot_id, quantity, unit_cost)
          SELECT sl.id, sr.lot_id, sum(sr.quantity), ll.cost_per_unit
          FROM inventory.stock_reservations sr
          JOIN inventory.sale_lines sl ON sl.id = sr.source_line_id
          JOIN (
            SELECT lot_id, part_id, round(sum(quantity * cost_per_unit) / sum(quantity), 2) AS cost_per_unit
            FROM inventory.lot_lines GROUP BY lot_id, part_id
          ) ll ON ll.lot_id = sr.lot_id AND ll.part_id = sr.part_id
          WHERE sl.sale_id = NEW.id AND sr.source_type = 'sale' AND sr.status = 'active'
          GROUP BY sl.id, sr.lot_id, ll.cost_per_unit;

          FOR v_res IN
            SELECT sr.* FROM inventory.stock_reservations sr
            JOIN inventory.sale_lines sl ON sl.id = sr.source_line_id
            WHERE sl.sale_id = NEW.id AND sr.source_type = 'sale' AND sr.status = 'active'
          LOOP
            INSERT INTO inventory.stock_ledger (
              part_id, lot_id, movement_type, quantity,
              source_document_type, source_document_id, source_document_line_id, actor
            ) VALUES (
              v_res.part_id, v_res.lot_id, 'sale', -v_res.quantity,
              'sale', NEW.id, v_res.source_line_id, NEW.reviewed_by
            );
            UPDATE inventory.stock_reservations SET status = 'consumed' WHERE id = v_res.id;
          END LOOP;
        ELSIF NEW.status IN ('rejected', 'expired') THEN
          UPDATE inventory.stock_reservations sr
          SET status = 'released'
          FROM inventory.sale_lines sl
          WHERE sl.id = sr.source_line_id AND sl.sale_id = NEW.id
            AND sr.source_type = 'sale' AND sr.status = 'active';
        END IF;

        RETURN NEW;
      END;
      $$;
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restore the original stock posting function first, because the new one writes to sale_line_costs.
    await queryRunner.query(`
CREATE OR REPLACE FUNCTION inventory.sales_on_status_change() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
      DECLARE
        v_res record;
      BEGIN
        IF NEW.status = OLD.status THEN
          RETURN NEW;
        END IF;

        IF NEW.status = 'approved' THEN
          IF now() > OLD.expires_at THEN
            RAISE EXCEPTION 'Cannot approve a sale after its 24-hour expiry';
          END IF;

          FOR v_res IN
            SELECT sr.* FROM inventory.stock_reservations sr
            JOIN inventory.sale_lines sl ON sl.id = sr.source_line_id
            WHERE sl.sale_id = NEW.id AND sr.source_type = 'sale' AND sr.status = 'active'
          LOOP
            INSERT INTO inventory.stock_ledger (
              part_id, lot_id, movement_type, quantity,
              source_document_type, source_document_id, source_document_line_id, actor
            ) VALUES (
              v_res.part_id, v_res.lot_id, 'sale', -v_res.quantity,
              'sale', NEW.id, v_res.source_line_id, NEW.reviewed_by
            );
            UPDATE inventory.stock_reservations SET status = 'consumed' WHERE id = v_res.id;
          END LOOP;
        ELSIF NEW.status IN ('rejected', 'expired') THEN
          UPDATE inventory.stock_reservations sr
          SET status = 'released'
          FROM inventory.sale_lines sl
          WHERE sl.id = sr.source_line_id AND sl.sale_id = NEW.id
            AND sr.source_type = 'sale' AND sr.status = 'active';
        END IF;

        RETURN NEW;
      END;
      $$;
`);

    await queryRunner.query(`
DROP TRIGGER IF EXISTS trg_sale_deliveries_check_approved ON inventory.sale_deliveries;
DROP FUNCTION IF EXISTS inventory.sale_deliveries_check_approved();
DROP TABLE IF EXISTS inventory.sale_deliveries;
DROP TABLE IF EXISTS inventory.sale_rejections;
DROP TABLE IF EXISTS inventory.sale_line_costs;
DROP FUNCTION IF EXISTS inventory.sale_records_reject_mutation();
DROP VIEW IF EXISTS inventory.v_sale_totals;
DROP VIEW IF EXISTS inventory.v_sale_line_totals;
DROP TRIGGER IF EXISTS trg_sales_lock_invoice_identity ON inventory.sales;
DROP FUNCTION IF EXISTS inventory.sales_lock_invoice_identity();
DROP TRIGGER IF EXISTS trg_sales_generate_invoice_no ON inventory.sales;
DROP FUNCTION IF EXISTS inventory.sales_generate_invoice_no();
DROP TABLE IF EXISTS inventory.sale_invoice_no_counters;
DROP INDEX IF EXISTS inventory.idx_sales_invoice_no;
ALTER TABLE inventory.sale_lines
    DROP CONSTRAINT IF EXISTS chk_sale_lines_discount_percent,
    DROP COLUMN IF EXISTS discount_percent;
ALTER TABLE inventory.sales
    DROP CONSTRAINT IF EXISTS chk_sales_discount_percent,
    DROP CONSTRAINT IF EXISTS chk_sales_credit_days,
    DROP COLUMN IF EXISTS discount_percent,
    DROP COLUMN IF EXISTS credit_days,
    DROP COLUMN IF EXISTS invoice_no,
    DROP COLUMN IF EXISTS company_id;
`);
  }
}
