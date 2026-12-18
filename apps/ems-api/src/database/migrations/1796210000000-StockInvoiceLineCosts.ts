import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Replace one wrong, never-executed migration file
// with a corrected one"): Step 1 deleted 1796210000000-
// StockInvoiceLineCostSnapshot.ts (outdated -- added a `line_cost_total`
// column, never run against any database, confirmed still sitting in
// `migrations/` with that exact content before deletion). Step 2 is this
// file, reusing that same timestamp number since the deleted migration
// never ran and so never occupied a real slot in `schema_migrations`.
//
// The SQL between this task's own markers is used exactly as written --
// not reformatted, not split, not re-derived. Same convention as the
// previous `stock_invoices` migrations: class/`name` property matching
// the filename, placed in the pending `migrations/` directory (not run
// against any database, per the task's own instruction), whole SQL
// passed as a single `queryRunner.query()` call, unmodified.
// `StockInvoicesSchema1796209000000` (already applied) was only read
// from, never edited, moved, or otherwise touched.
//
// Dependency check (against database/schema_dump_65(with_data).sql --
// confirmed still the newest schema dump in the repo before relying on
// it, not assumed):
//   - stock_invoices.invoice_lines -- table exists.
//   - stock_invoices.invoices_before_update() -- function exists; this
//     is the function this migration's up() replaces.
//   - inventory.lots(id) -- table exists.
//   - inventory.stock_reservations(source_line_id, source_type, status,
//     lot_id, part_id, quantity) -- table exists, every column the new
//     trigger body reads is present.
//   - inventory.sale_lines(id) -- table exists.
//   - inventory.lot_lines(lot_id, part_id, cost_per_unit) -- table
//     exists, all three named columns present.
//   All six dependencies confirmed present; none missing.
export class StockInvoiceLineCosts1796210000000 implements MigrationInterface {
  name = 'StockInvoiceLineCosts1796210000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
-- Cost snapshot per invoice line, split by lot (cost per piece of each lot that was cut).
-- Rows are written when the invoice is approved and never changed afterwards.
CREATE TABLE stock_invoices.invoice_line_costs (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_line_id uuid NOT NULL REFERENCES stock_invoices.invoice_lines(id) ON DELETE CASCADE,
    lot_id          uuid NOT NULL REFERENCES inventory.lots(id),
    quantity        numeric(12,3) NOT NULL CHECK (quantity > 0),
    unit_cost       numeric(14,2) NOT NULL CHECK (unit_cost >= 0),
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (invoice_line_id, lot_id)
);

CREATE INDEX idx_stock_invoice_line_costs_line ON stock_invoices.invoice_line_costs (invoice_line_id);

CREATE FUNCTION stock_invoices.line_costs_reject_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Invoice line costs are a snapshot and cannot be changed';
END $$;

CREATE TRIGGER trg_stock_invoice_line_costs_immutable
    BEFORE UPDATE ON stock_invoices.invoice_line_costs
    FOR EACH ROW EXECUTE FUNCTION stock_invoices.line_costs_reject_mutation();

CREATE OR REPLACE FUNCTION stock_invoices.invoices_before_update() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_sale_id uuid;
    v_line    record;
    v_sl_id   uuid;
BEGIN
    -- content is frozen once the invoice has left draft
    IF OLD.status <> 'draft' AND NEW.status = OLD.status AND
       ROW(NEW.company_id, NEW.client_id, NEW.customer_first_name, NEW.customer_last_name,
           NEW.customer_address, NEW.customer_tax_id, NEW.vessel_id, NEW.vessel_name,
           NEW.due_at, NEW.payment_method, NEW.discount_type, NEW.discount_value)
       IS DISTINCT FROM
       ROW(OLD.company_id, OLD.client_id, OLD.customer_first_name, OLD.customer_last_name,
           OLD.customer_address, OLD.customer_tax_id, OLD.vessel_id, OLD.vessel_name,
           OLD.due_at, OLD.payment_method, OLD.discount_type, OLD.discount_value) THEN
        RAISE EXCEPTION 'Invoice % cannot be edited in status %', OLD.invoice_no, OLD.status;
    END IF;

    IF NEW.status = OLD.status THEN
        RETURN NEW;
    END IF;

    IF NOT ((OLD.status, NEW.status) IN (
        ('draft', 'pending_approval'), ('draft', 'cancelled'),
        ('pending_approval', 'approved'), ('pending_approval', 'draft'), ('pending_approval', 'cancelled'),
        ('approved', 'delivered'))) THEN
        RAISE EXCEPTION 'Invalid invoice status change: % -> %', OLD.status, NEW.status;
    END IF;

    IF NEW.status = 'pending_approval' AND
       NOT EXISTS (SELECT 1 FROM stock_invoices.invoice_lines WHERE invoice_id = NEW.id) THEN
        RAISE EXCEPTION 'Invoice % has no lines', OLD.invoice_no;
    END IF;

    -- draft -> pending_approval: create the inventory.sales + sale_lines.
    -- The existing sale_lines trigger reserves stock FIFO and raises
    -- "Insufficient available stock" when there is not enough (the whole submit fails).
    IF NEW.status = 'pending_approval' THEN
        INSERT INTO inventory.sales (created_by, customer_name, vessel_name, customer_tax_id,
                                     customer_address, payment_method, note)
        VALUES (NEW.issued_by,
                trim(NEW.customer_first_name || ' ' || COALESCE(NEW.customer_last_name, '')),
                NEW.vessel_name, NEW.customer_tax_id, NEW.customer_address,
                NEW.payment_method::text, 'Invoice ' || NEW.invoice_no)
        RETURNING id INTO v_sale_id;

        FOR v_line IN SELECT * FROM stock_invoices.invoice_lines WHERE invoice_id = NEW.id ORDER BY line_no LOOP
            INSERT INTO inventory.sale_lines (sale_id, part_id, quantity, original_price, sold_price)
            VALUES (v_sale_id, v_line.item_id, v_line.quantity, v_line.original_price, v_line.unit_price)
            RETURNING id INTO v_sl_id;
            UPDATE stock_invoices.invoice_lines SET sale_line_id = v_sl_id WHERE id = v_line.id;
        END LOOP;
        NEW.sale_id := v_sale_id;
        -- a new review round: forget the previous reviewer
        NEW.reviewed_by := NULL;
        NEW.reviewed_at := NULL;
    END IF;

    -- approved: let the existing inventory.sales trigger post the stock ledger
    IF NEW.status = 'approved' THEN
        IF NEW.reviewed_by IS NULL THEN
            RAISE EXCEPTION 'reviewed_by is required to approve invoice %', OLD.invoice_no;
        END IF;
        NEW.reviewed_at := COALESCE(NEW.reviewed_at, now());

        -- cost snapshot: one row per lot that supplies each line (quantity and that lot's
        -- cost_per_unit). Must run before the sale is approved, because approving the
        -- sale turns the active reservations into 'consumed'.
        INSERT INTO stock_invoices.invoice_line_costs (invoice_line_id, lot_id, quantity, unit_cost)
        SELECT il.id, sr.lot_id, sum(sr.quantity), ll.cost_per_unit
        FROM inventory.stock_reservations sr
        JOIN inventory.sale_lines sl ON sl.id = sr.source_line_id
        JOIN stock_invoices.invoice_lines il ON il.sale_line_id = sl.id AND il.invoice_id = OLD.id
        JOIN inventory.lot_lines ll ON ll.lot_id = sr.lot_id AND ll.part_id = sr.part_id
        WHERE sl.sale_id = OLD.sale_id AND sr.source_type = 'sale' AND sr.status = 'active'
        GROUP BY il.id, sr.lot_id, ll.cost_per_unit;
        UPDATE inventory.sales
        SET status = 'approved', reviewed_by = NEW.reviewed_by, reviewed_at = NEW.reviewed_at
        WHERE id = OLD.sale_id;
    END IF;

    -- rejected (back to draft) or cancelled while pending: release the reservation
    IF OLD.status = 'pending_approval' AND NEW.status IN ('draft', 'cancelled') THEN
        UPDATE inventory.sales
        SET status = 'rejected', reviewed_by = NEW.reviewed_by, reviewed_at = now()
        WHERE id = OLD.sale_id;
        UPDATE stock_invoices.invoice_lines SET sale_line_id = NULL WHERE invoice_id = OLD.id;
        NEW.sale_id := NULL;
        IF NEW.status = 'draft' THEN
            NEW.reviewed_at := now();
        END IF;
    END IF;

    IF NEW.status = 'delivered' THEN
        NEW.delivered_at := COALESCE(NEW.delivered_at, now());
    END IF;

    RETURN NEW;
END $$;
`);
  }

  // claude_prompt.txt's own explicit instruction for this file: "down()
  // must undo only this migration: restore stock_invoices.
  // invoices_before_update() to its exact previous body as it exists in
  // the already-applied StockInvoicesSchema1796209000000 migration (copy
  // it from there, without editing that file), then drop trigger/function
  // stock_invoices.line_costs_reject_mutation and DROP TABLE
  // stock_invoices.invoice_line_costs. Do not drop the schema." The
  // function body below is copied verbatim from 1796209000000-
  // StockInvoicesSchema.ts's own up() (lines 340-427 of that file, read
  // directly, re-confirmed this round, not retyped from memory) -- that
  // file itself was only read from, never opened for editing.
  //
  // Drop order: the trigger on stock_invoices.invoice_line_costs is
  // dropped before its own function (a trigger cannot outlive the
  // function it executes), and the table is dropped last, after both --
  // dropping the table first would also remove the trigger automatically
  // (CASCADE-by-ownership for a table's own triggers), but naming each
  // drop explicitly, in dependency order, matches this task's own literal
  // instruction ("drop trigger/function ... and DROP TABLE ...") rather
  // than relying on an implicit side effect.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
CREATE OR REPLACE FUNCTION stock_invoices.invoices_before_update() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_sale_id uuid;
    v_line    record;
    v_sl_id   uuid;
BEGIN
    -- content is frozen once the invoice has left draft
    IF OLD.status <> 'draft' AND NEW.status = OLD.status AND
       ROW(NEW.company_id, NEW.client_id, NEW.customer_first_name, NEW.customer_last_name,
           NEW.customer_address, NEW.customer_tax_id, NEW.vessel_id, NEW.vessel_name,
           NEW.due_at, NEW.payment_method, NEW.discount_type, NEW.discount_value)
       IS DISTINCT FROM
       ROW(OLD.company_id, OLD.client_id, OLD.customer_first_name, OLD.customer_last_name,
           OLD.customer_address, OLD.customer_tax_id, OLD.vessel_id, OLD.vessel_name,
           OLD.due_at, OLD.payment_method, OLD.discount_type, OLD.discount_value) THEN
        RAISE EXCEPTION 'Invoice % cannot be edited in status %', OLD.invoice_no, OLD.status;
    END IF;

    IF NEW.status = OLD.status THEN
        RETURN NEW;
    END IF;

    IF NOT ((OLD.status, NEW.status) IN (
        ('draft', 'pending_approval'), ('draft', 'cancelled'),
        ('pending_approval', 'approved'), ('pending_approval', 'draft'), ('pending_approval', 'cancelled'),
        ('approved', 'delivered'))) THEN
        RAISE EXCEPTION 'Invalid invoice status change: % -> %', OLD.status, NEW.status;
    END IF;

    IF NEW.status = 'pending_approval' AND
       NOT EXISTS (SELECT 1 FROM stock_invoices.invoice_lines WHERE invoice_id = NEW.id) THEN
        RAISE EXCEPTION 'Invoice % has no lines', OLD.invoice_no;
    END IF;

    -- draft -> pending_approval: create the inventory.sales + sale_lines.
    -- The existing sale_lines trigger reserves stock FIFO and raises
    -- "Insufficient available stock" when there is not enough (the whole submit fails).
    IF NEW.status = 'pending_approval' THEN
        INSERT INTO inventory.sales (created_by, customer_name, vessel_name, customer_tax_id,
                                     customer_address, payment_method, note)
        VALUES (NEW.issued_by,
                trim(NEW.customer_first_name || ' ' || COALESCE(NEW.customer_last_name, '')),
                NEW.vessel_name, NEW.customer_tax_id, NEW.customer_address,
                NEW.payment_method::text, 'Invoice ' || NEW.invoice_no)
        RETURNING id INTO v_sale_id;

        FOR v_line IN SELECT * FROM stock_invoices.invoice_lines WHERE invoice_id = NEW.id ORDER BY line_no LOOP
            INSERT INTO inventory.sale_lines (sale_id, part_id, quantity, original_price, sold_price)
            VALUES (v_sale_id, v_line.item_id, v_line.quantity, v_line.original_price, v_line.unit_price)
            RETURNING id INTO v_sl_id;
            UPDATE stock_invoices.invoice_lines SET sale_line_id = v_sl_id WHERE id = v_line.id;
        END LOOP;
        NEW.sale_id := v_sale_id;
        -- a new review round: forget the previous reviewer
        NEW.reviewed_by := NULL;
        NEW.reviewed_at := NULL;
    END IF;

    -- approved: let the existing inventory.sales trigger post the stock ledger
    IF NEW.status = 'approved' THEN
        IF NEW.reviewed_by IS NULL THEN
            RAISE EXCEPTION 'reviewed_by is required to approve invoice %', OLD.invoice_no;
        END IF;
        NEW.reviewed_at := COALESCE(NEW.reviewed_at, now());
        UPDATE inventory.sales
        SET status = 'approved', reviewed_by = NEW.reviewed_by, reviewed_at = NEW.reviewed_at
        WHERE id = OLD.sale_id;
    END IF;

    -- rejected (back to draft) or cancelled while pending: release the reservation
    IF OLD.status = 'pending_approval' AND NEW.status IN ('draft', 'cancelled') THEN
        UPDATE inventory.sales
        SET status = 'rejected', reviewed_by = NEW.reviewed_by, reviewed_at = now()
        WHERE id = OLD.sale_id;
        UPDATE stock_invoices.invoice_lines SET sale_line_id = NULL WHERE invoice_id = OLD.id;
        NEW.sale_id := NULL;
        IF NEW.status = 'draft' THEN
            NEW.reviewed_at := now();
        END IF;
    END IF;

    IF NEW.status = 'delivered' THEN
        NEW.delivered_at := COALESCE(NEW.delivered_at, now());
    END IF;

    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_stock_invoice_line_costs_immutable ON stock_invoices.invoice_line_costs;
DROP FUNCTION IF EXISTS stock_invoices.line_costs_reject_mutation();
DROP TABLE stock_invoices.invoice_line_costs;
`);
  }
}
