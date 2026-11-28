"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryReviewColumns1788539000000 = void 0;
class InventoryReviewColumns1788539000000 {
    constructor() {
        this.name = 'InventoryReviewColumns1788539000000';
    }
    async up(queryRunner) {
        for (const table of ['requisitions', 'sales', 'returns']) {
            await queryRunner.query(`ALTER TABLE inventory.${table} RENAME COLUMN approved_by TO reviewed_by;`);
            await queryRunner.query(`ALTER TABLE inventory.${table} RENAME COLUMN approved_at TO reviewed_at;`);
            await queryRunner.query(`ALTER TABLE inventory.${table} RENAME CONSTRAINT ${table}_approved_by_fkey TO ${table}_reviewed_by_fkey;`);
        }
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
              'requisition', NEW.id, v_res.source_line_id, NEW.reviewed_by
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
              'return', NEW.id, v_line.id, NEW.reviewed_by
            );
          END LOOP;
        END IF;

        RETURN NEW;
      END;
      $$;
    `);
    }
    async down(queryRunner) {
        for (const table of ['requisitions', 'sales', 'returns']) {
            await queryRunner.query(`ALTER TABLE inventory.${table} RENAME CONSTRAINT ${table}_reviewed_by_fkey TO ${table}_approved_by_fkey;`);
            await queryRunner.query(`ALTER TABLE inventory.${table} RENAME COLUMN reviewed_at TO approved_at;`);
            await queryRunner.query(`ALTER TABLE inventory.${table} RENAME COLUMN reviewed_by TO approved_by;`);
        }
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
    }
}
exports.InventoryReviewColumns1788539000000 = InventoryReviewColumns1788539000000;
