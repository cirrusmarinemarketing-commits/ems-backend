// claude_prompt.txt ("Rework the Cirrus inventory system to the new
// design"): fifth of six migrations. Requisition, Return and Sale
// requests, plus the stock reservation mechanism shared by Requisition
// and Sale.
//
// Common rules enforced here at the DATABASE level (not only in the API,
// per the task's own explicit instruction for approval immutability):
// - "Once approved, it must not be modifiable or deletable in any case,
//   not even by admin" -- trg_*_block_approved_mutation on every header
//   and line table rejects any UPDATE/DELETE once the header's status is
//   'approved', unconditionally, no bypass.
// - "A request lives for 24 hours. ... Approving after expiry must be
//   impossible." -- the approval trigger itself refuses if now() >
//   expires_at, regardless of whether a batch job has already flipped the
//   stored status to 'expired'. There is deliberately no 'cancelled'
//   status value in inventory.request_status at all, so "the requester
//   cannot cancel it manually" is true by construction, not by omission
//   in the API. Actually expiring a stale 'pending' row into 'expired'
//   (so it stops showing as pending, and its reservations are released)
//   is a background job this round does NOT add to the database --
//   that belongs in the backend (see inventory_new.md's open items) --
//   but the DB-level approval guard above is correct with or without it.
// - "Requisition and sale requests reserve stock as soon as the request
//   is created. The system picks lots by FIFO." -- inventory.fifo_reserve(),
//   called by a trigger on each line table's AFTER INSERT. Fails the
//   whole insert if there isn't enough unreserved stock across all lots.
// - "A rejection (including expiry) releases the reservation." --
//   trg_*_release_reservations_on_close.
// - "Snapshot the per-unit price on each line at request time" --
//   unit_price_snapshot / original_price columns, set by the caller from
//   the live inventory.items.unit_price at insert time (application
//   responsibility; not re-derived here, since the whole point of a
//   snapshot is that it does NOT follow later master-price changes).
// - "If a requisition spans multiple lots, split the ledger into multiple
//   rows per lot." -- one stock_ledger row per consumed reservation row,
//   posted at approval time.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class InventoryRedesignRequests1788538000000 implements MigrationInterface {
  name = 'InventoryRedesignRequests1788538000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE inventory.request_status AS ENUM ('pending', 'approved', 'rejected', 'expired');
    `);
    await queryRunner.query(`
      CREATE TYPE inventory.reservation_status AS ENUM ('active', 'released', 'consumed');
    `);
    await queryRunner.query(`
      CREATE TYPE inventory.reservation_source_type AS ENUM ('requisition', 'sale');
    `);

    // --- stock_reservations ---
    await queryRunner.query(`
      CREATE TABLE inventory.stock_reservations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        source_type inventory.reservation_source_type NOT NULL,
        source_line_id uuid NOT NULL,
        part_id uuid NOT NULL REFERENCES inventory.items(id) ON DELETE RESTRICT,
        lot_id uuid NOT NULL REFERENCES inventory.lots(id) ON DELETE RESTRICT,
        quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
        status inventory.reservation_status NOT NULL DEFAULT 'active',
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_inventory_stock_reservations_source ON inventory.stock_reservations(source_type, source_line_id);
      CREATE INDEX idx_inventory_stock_reservations_lot_id ON inventory.stock_reservations(lot_id);
    `);

    // Net-of-reserved balance view, now that reservations exist.
    await queryRunner.query(`
      CREATE VIEW inventory.part_balances_available AS
      SELECT
        b.part_id,
        b.balance,
        COALESCE(r.reserved, 0)::numeric(12,3) AS reserved,
        (b.balance - COALESCE(r.reserved, 0))::numeric(12,3) AS available
      FROM inventory.part_balances b
      LEFT JOIN (
        SELECT part_id, SUM(quantity) AS reserved
        FROM inventory.stock_reservations
        WHERE status = 'active'
        GROUP BY part_id
      ) r ON r.part_id = b.part_id;
    `);

    // FIFO reservation: picks oldest-received lots first, up to the
    // quantity available in each (balance for that lot minus whatever is
    // already actively reserved against it). Raises if total available
    // stock is insufficient, so the whole request fails atomically rather
    // than reserving a partial amount.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.fifo_reserve(
        p_part_id uuid,
        p_quantity numeric,
        p_source_type inventory.reservation_source_type,
        p_source_line_id uuid
      ) RETURNS void
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_remaining numeric := p_quantity;
        v_lot record;
        v_take numeric;
      BEGIN
        FOR v_lot IN
          SELECT
            l.id AS lot_id,
            (COALESCE(lb.balance, 0) - COALESCE((
              SELECT SUM(sr.quantity) FROM inventory.stock_reservations sr
              WHERE sr.lot_id = l.id AND sr.status = 'active'
            ), 0)) AS lot_available
          FROM inventory.lots l
          JOIN inventory.lot_lines ll ON ll.lot_id = l.id AND ll.part_id = p_part_id
          LEFT JOIN inventory.part_lot_balances lb ON lb.lot_id = l.id AND lb.part_id = p_part_id
          GROUP BY l.id, l.received_at, lb.balance
          ORDER BY l.received_at ASC
        LOOP
          EXIT WHEN v_remaining <= 0;
          IF v_lot.lot_available <= 0 THEN
            CONTINUE;
          END IF;

          v_take := LEAST(v_remaining, v_lot.lot_available);
          INSERT INTO inventory.stock_reservations (source_type, source_line_id, part_id, lot_id, quantity)
          VALUES (p_source_type, p_source_line_id, p_part_id, v_lot.lot_id, v_take);
          v_remaining := v_remaining - v_take;
        END LOOP;

        IF v_remaining > 0 THEN
          RAISE EXCEPTION 'Insufficient available stock for part % -- short by %', p_part_id, v_remaining;
        END IF;
      END;
      $$;
    `);

    // --- requisitions ---
    await queryRunner.query(`
      CREATE TABLE inventory.requisitions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        requested_by uuid NOT NULL REFERENCES core.users(id),
        status inventory.request_status NOT NULL DEFAULT 'pending',
        approved_by uuid REFERENCES core.users(id),
        approved_at timestamptz,
        evidence_image_path text,
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
      );
    `);
    await queryRunner.query(`
      CREATE TABLE inventory.requisition_lines (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        requisition_id uuid NOT NULL REFERENCES inventory.requisitions(id) ON DELETE CASCADE,
        part_id uuid NOT NULL REFERENCES inventory.items(id) ON DELETE RESTRICT,
        quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
        unit_price_snapshot numeric(14,2) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_inventory_requisition_lines_requisition_id ON inventory.requisition_lines(requisition_id);
    `);

    // --- sales ---
    await queryRunner.query(`
      CREATE TABLE inventory.sales (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        created_by uuid NOT NULL REFERENCES core.users(id),
        customer_name text NOT NULL,
        vessel_name text,
        status inventory.request_status NOT NULL DEFAULT 'pending',
        approved_by uuid REFERENCES core.users(id),
        approved_at timestamptz,
        evidence_image_path text,
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
      );
    `);
    await queryRunner.query(`
      CREATE TABLE inventory.sale_lines (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        sale_id uuid NOT NULL REFERENCES inventory.sales(id) ON DELETE CASCADE,
        part_id uuid NOT NULL REFERENCES inventory.items(id) ON DELETE RESTRICT,
        quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
        original_price numeric(14,2) NOT NULL,
        sold_price numeric(14,2) NOT NULL,
        line_total numeric(14,2) GENERATED ALWAYS AS (quantity * sold_price) STORED,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_inventory_sale_lines_sale_id ON inventory.sale_lines(sale_id);
    `);

    // --- returns ---
    await queryRunner.query(`
      CREATE TABLE inventory.returns (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        returned_by uuid NOT NULL REFERENCES core.users(id),
        status inventory.request_status NOT NULL DEFAULT 'pending',
        approved_by uuid REFERENCES core.users(id),
        approved_at timestamptz,
        evidence_image_path text,
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
      );
    `);
    await queryRunner.query(`
      CREATE TABLE inventory.return_lines (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        return_id uuid NOT NULL REFERENCES inventory.returns(id) ON DELETE CASCADE,
        requisition_line_id uuid NOT NULL REFERENCES inventory.requisition_lines(id) ON DELETE RESTRICT,
        quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_inventory_return_lines_return_id ON inventory.return_lines(return_id);
      CREATE INDEX idx_inventory_return_lines_requisition_line_id ON inventory.return_lines(requisition_line_id);
    `);

    // --- enforce "the returner's own requisitions" at line-insert time ---
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.return_lines_check_ownership()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_returner uuid;
        v_requester uuid;
      BEGIN
        SELECT returned_by INTO v_returner FROM inventory.returns WHERE id = NEW.return_id;
        SELECT r.requested_by INTO v_requester
        FROM inventory.requisition_lines rl
        JOIN inventory.requisitions r ON r.id = rl.requisition_id
        WHERE rl.id = NEW.requisition_line_id;

        IF v_requester IS DISTINCT FROM v_returner THEN
          RAISE EXCEPTION 'A return can only include lines from the returner''s own requisitions';
        END IF;
        RETURN NEW;
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_return_lines_check_ownership
      BEFORE INSERT ON inventory.return_lines
      FOR EACH ROW EXECUTE FUNCTION inventory.return_lines_check_ownership();
    `);

    // --- FIFO reservation on create (requisition + sale only) ---
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.requisition_lines_reserve()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      BEGIN
        PERFORM inventory.fifo_reserve(NEW.part_id, NEW.quantity, 'requisition', NEW.id);
        RETURN NEW;
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_requisition_lines_reserve
      AFTER INSERT ON inventory.requisition_lines
      FOR EACH ROW EXECUTE FUNCTION inventory.requisition_lines_reserve();
    `);
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.sale_lines_reserve()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      BEGIN
        PERFORM inventory.fifo_reserve(NEW.part_id, NEW.quantity, 'sale', NEW.id);
        RETURN NEW;
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_sale_lines_reserve
      AFTER INSERT ON inventory.sale_lines
      FOR EACH ROW EXECUTE FUNCTION inventory.sale_lines_reserve();
    `);

    // --- approval processing: requisitions ---
    // Consumes this requisition's active reservations, posts one ledger
    // row per consumed reservation (negative quantity -- stock leaving).
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.requisitions_on_status_change()
      RETURNS trigger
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
            RAISE EXCEPTION 'Cannot approve a requisition after its 24-hour expiry';
          END IF;

          FOR v_res IN
            SELECT sr.* FROM inventory.stock_reservations sr
            JOIN inventory.requisition_lines rl ON rl.id = sr.source_line_id
            WHERE rl.requisition_id = NEW.id AND sr.source_type = 'requisition' AND sr.status = 'active'
          LOOP
            INSERT INTO inventory.stock_ledger (
              part_id, lot_id, movement_type, quantity,
              source_document_type, source_document_id, source_document_line_id, actor
            ) VALUES (
              v_res.part_id, v_res.lot_id, 'requisition', -v_res.quantity,
              'requisition', NEW.id, v_res.source_line_id, NEW.approved_by
            );
            UPDATE inventory.stock_reservations SET status = 'consumed' WHERE id = v_res.id;
          END LOOP;
        ELSIF NEW.status IN ('rejected', 'expired') THEN
          UPDATE inventory.stock_reservations sr
          SET status = 'released'
          FROM inventory.requisition_lines rl
          WHERE rl.id = sr.source_line_id AND rl.requisition_id = NEW.id
            AND sr.source_type = 'requisition' AND sr.status = 'active';
        END IF;

        RETURN NEW;
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_requisitions_on_status_change
      BEFORE UPDATE ON inventory.requisitions
      FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM OLD.status)
      EXECUTE FUNCTION inventory.requisitions_on_status_change();
    `);

    // --- approval processing: sales (same shape as requisitions) ---
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.sales_on_status_change()
      RETURNS trigger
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
              'sale', NEW.id, v_res.source_line_id, NEW.approved_by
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
      CREATE TRIGGER trg_sales_on_status_change
      BEFORE UPDATE ON inventory.sales
      FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM OLD.status)
      EXECUTE FUNCTION inventory.sales_on_status_change();
    `);

    // --- approval processing: returns ---
    // Returns never reserve stock, so there is nothing to consume/release
    // here -- only return-policy + cumulative-quantity validation, then
    // posting ledger rows (positive quantity -- stock coming back).
    // Simplification (no spec guidance for this exact case, documented in
    // inventory_new.md): when the original requisition line was fulfilled
    // from more than one lot, the returned quantity is credited back to
    // the single oldest lot that originally fulfilled it, not split
    // proportionally across all of them.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.returns_on_status_change()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_line record;
        v_policy inventory.return_policy;
        v_requisitioned numeric;
        v_already_returned numeric;
        v_credit_lot_id uuid;
      BEGIN
        IF NEW.status = OLD.status THEN
          RETURN NEW;
        END IF;

        IF NEW.status = 'approved' THEN
          IF now() > OLD.expires_at THEN
            RAISE EXCEPTION 'Cannot approve a return after its 24-hour expiry';
          END IF;

          FOR v_line IN
            SELECT rtl.id, rtl.requisition_line_id, rtl.quantity, rl.part_id, rl.quantity AS requisition_quantity
            FROM inventory.return_lines rtl
            JOIN inventory.requisition_lines rl ON rl.id = rtl.requisition_line_id
            WHERE rtl.return_id = NEW.id
          LOOP
            SELECT return_policy INTO v_policy FROM inventory.items WHERE id = v_line.part_id;

            SELECT COALESCE(SUM(rtl2.quantity), 0) INTO v_already_returned
            FROM inventory.return_lines rtl2
            JOIN inventory.returns rt2 ON rt2.id = rtl2.return_id
            WHERE rtl2.requisition_line_id = v_line.requisition_line_id
              AND rt2.status = 'approved' AND rtl2.id <> v_line.id;

            IF v_policy = 'none' THEN
              RAISE EXCEPTION 'This part''s return policy does not allow returns';
            ELSIF v_policy = 'full' THEN
              IF v_already_returned > 0 OR v_line.quantity <> v_line.requisition_quantity THEN
                RAISE EXCEPTION 'This part must be returned in full, in one request';
              END IF;
            ELSE
              IF v_already_returned + v_line.quantity > v_line.requisition_quantity THEN
                RAISE EXCEPTION 'Returned quantity would exceed the quantity originally issued';
              END IF;
            END IF;

            SELECT sr.lot_id INTO v_credit_lot_id
            FROM inventory.stock_reservations sr
            WHERE sr.source_type = 'requisition' AND sr.source_line_id = v_line.requisition_line_id
            ORDER BY sr.created_at ASC
            LIMIT 1;

            INSERT INTO inventory.stock_ledger (
              part_id, lot_id, movement_type, quantity,
              source_document_type, source_document_id, source_document_line_id, actor
            ) VALUES (
              v_line.part_id, v_credit_lot_id, 'return', v_line.quantity,
              'return', NEW.id, v_line.id, NEW.approved_by
            );
          END LOOP;
        END IF;

        RETURN NEW;
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_returns_on_status_change
      BEFORE UPDATE ON inventory.returns
      FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM OLD.status)
      EXECUTE FUNCTION inventory.returns_on_status_change();
    `);

    // --- DB-level approval immutability, every header + line table ---
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.block_mutation_of_approved_header()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      BEGIN
        IF OLD.status = 'approved' THEN
          RAISE EXCEPTION 'An approved % cannot be modified or deleted', TG_TABLE_NAME;
        END IF;
        RETURN COALESCE(NEW, OLD);
      END;
      $$;
    `);
    for (const table of ['requisitions', 'sales', 'returns']) {
      await queryRunner.query(`
        CREATE TRIGGER trg_${table}_block_approved_mutation
        BEFORE UPDATE OR DELETE ON inventory.${table}
        FOR EACH ROW EXECUTE FUNCTION inventory.block_mutation_of_approved_header();
      `);
    }

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.block_mutation_of_approved_requisition_line()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_status inventory.request_status;
      BEGIN
        SELECT status INTO v_status FROM inventory.requisitions WHERE id = COALESCE(NEW.requisition_id, OLD.requisition_id);
        IF v_status = 'approved' THEN
          RAISE EXCEPTION 'Lines of an approved requisition cannot be modified or deleted';
        END IF;
        RETURN COALESCE(NEW, OLD);
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_requisition_lines_block_approved_mutation
      BEFORE UPDATE OR DELETE ON inventory.requisition_lines
      FOR EACH ROW EXECUTE FUNCTION inventory.block_mutation_of_approved_requisition_line();
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.block_mutation_of_approved_sale_line()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_status inventory.request_status;
      BEGIN
        SELECT status INTO v_status FROM inventory.sales WHERE id = COALESCE(NEW.sale_id, OLD.sale_id);
        IF v_status = 'approved' THEN
          RAISE EXCEPTION 'Lines of an approved sale cannot be modified or deleted';
        END IF;
        RETURN COALESCE(NEW, OLD);
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_sale_lines_block_approved_mutation
      BEFORE UPDATE OR DELETE ON inventory.sale_lines
      FOR EACH ROW EXECUTE FUNCTION inventory.block_mutation_of_approved_sale_line();
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.block_mutation_of_approved_return_line()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_status inventory.request_status;
      BEGIN
        SELECT status INTO v_status FROM inventory.returns WHERE id = COALESCE(NEW.return_id, OLD.return_id);
        IF v_status = 'approved' THEN
          RAISE EXCEPTION 'Lines of an approved return cannot be modified or deleted';
        END IF;
        RETURN COALESCE(NEW, OLD);
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_return_lines_block_approved_mutation
      BEFORE UPDATE OR DELETE ON inventory.return_lines
      FOR EACH ROW EXECUTE FUNCTION inventory.block_mutation_of_approved_return_line();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.return_lines;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.returns;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.sale_lines;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.sales;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.requisition_lines;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.requisitions;`);
    await queryRunner.query(`DROP VIEW IF EXISTS inventory.part_balances_available;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_reservations;`);

    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.block_mutation_of_approved_return_line();`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.block_mutation_of_approved_sale_line();`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.block_mutation_of_approved_requisition_line();`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.block_mutation_of_approved_header();`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.returns_on_status_change();`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.sales_on_status_change();`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.requisitions_on_status_change();`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.sale_lines_reserve();`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.requisition_lines_reserve();`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.return_lines_check_ownership();`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.fifo_reserve(uuid, numeric, inventory.reservation_source_type, uuid);`);

    await queryRunner.query(`DROP TYPE IF EXISTS inventory.reservation_source_type;`);
    await queryRunner.query(`DROP TYPE IF EXISTS inventory.reservation_status;`);
    await queryRunner.query(`DROP TYPE IF EXISTS inventory.request_status;`);
  }
}
