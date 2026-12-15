import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Issue 5 -- Requisition Line Unit Cost Snapshot,
// Phase 2: Implementation"): preserves the actual acquisition cost of
// stock at the moment it is issued against a Requisition, and protects
// the one table that cost is sourced from against later mutation.
// Builds directly on the design this session's own Phase 1 investigation
// report established (see progress_log_v2.md) -- confirmed there, fresh
// against the current schema, that:
// - `inventory.stock_ledger` has no cost column of any kind today.
// - `inventory.lot_lines.cost_per_unit` is the one authoritative
//   acquisition cost, append-only *by convention* (no application code
//   path updates it after insert) but NOT append-only by database
//   enforcement.
// - `inventory.requisitions_on_status_change()` (the trigger that turns
//   an active `stock_reservations` row into a real `stock_ledger`
//   'requisition' movement at approval) is the one and only authoritative
//   point where "this quantity, from this Lot, was actually issued"
//   becomes true -- exactly where a cost snapshot belongs.
//
// Three changes, in one migration, applied together so the column exists
// before the trigger that populates it is replaced:
// 1. `inventory.stock_ledger.cost_per_unit_snapshot` (nullable numeric) --
//    additive only. Every existing row gets NULL, which is correct, not
//    a gap to backfill (claude_prompt.txt, Approved Business Decision 7:
//    "Historical issue records without a captured cost must remain
//    NULL... never backfill").
// 2. `inventory.requisitions_on_status_change()` rewritten (CREATE OR
//    REPLACE, reproducing every existing line from the current version
//    in `1788539000000-InventoryReviewColumns.ts`'s own `up()` verbatim,
//    confirmed to be the latest definition before this migration by
//    grepping every migration for a redefinition -- only one additional
//    statement is added inside the existing per-reservation loop: look up
//    `lot_lines.cost_per_unit` for that reservation's own `(lot_id,
//    part_id)` and pass it into the same `stock_ledger` INSERT the
//    trigger already performs. Nothing else about this function changes
//    -- same loop, same one-row-per-Lot structure (Approved Business
//    Decision 2: "preserve the existing one-row-per-Lot issue
//    structure... do not calculate an average across Lots" -- this
//    lookup is per-iteration, inside the existing per-reservation loop,
//    so it is structurally impossible for this to average anything), same
//    rejected/expired branch, same actor column (`NEW.reviewed_by`).
//    `items.unit_price` (the selling price) is never read anywhere in
//    this function, before or after this change.
// 3. `inventory.lot_lines` gains a `BEFORE UPDATE OR DELETE` append-only
//    trigger, matching the exact pattern already established on
//    `inventory.stock_ledger` and this session's own
//    `inventory.return_line_lot_allocations` -- unconditionally rejects
//    any UPDATE or DELETE. Confirmed safe before writing this: a
//    repository-wide search found zero application code path that ever
//    updates or deletes a `lot_lines` row after creation (`item-lots.
//    service.ts`'s own `update()` only ever touches the `lots` header's
//    `supplier_id`/`note`; `stock-adjustments.service.ts`'s two
//    references to `lot_lines` are both plain, read-only SELECTs for a
//    lot-line search/picker). No existing legitimate workflow is broken
//    by this -- there was nothing to conflict with.
export class RequisitionIssueCostSnapshot1796198000000 implements MigrationInterface {
  name = 'RequisitionIssueCostSnapshot1796198000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- 1. Additive column, nullable -- existing rows stay NULL. -------
    await queryRunner.query(`
      ALTER TABLE inventory.stock_ledger
        ADD COLUMN cost_per_unit_snapshot numeric(14,2) NULL;
    `);

    // --- 2. Rewritten approval trigger: captures the Lot's cost at the ---
    // --- exact moment it turns a reservation into a real issue. ---------
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.requisitions_on_status_change()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_res record;
        v_cost_per_unit numeric(14,2);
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
            -- claude_prompt.txt (Approved Business Decision 1/2): the
            -- exact Lot that supplied this specific reservation's own
            -- quantity -- never an average, never items.unit_price. One
            -- lookup per reservation row, inside this same per-Lot loop
            -- the trigger already ran -- structurally cannot blend two
            -- Lots' costs together, because it never sees more than one
            -- Lot per iteration.
            SELECT cost_per_unit INTO v_cost_per_unit
            FROM inventory.lot_lines
            WHERE lot_id = v_res.lot_id AND part_id = v_res.part_id;

            INSERT INTO inventory.stock_ledger (
              part_id, lot_id, movement_type, quantity,
              source_document_type, source_document_id, source_document_line_id, actor,
              cost_per_unit_snapshot
            ) VALUES (
              v_res.part_id, v_res.lot_id, 'requisition', -v_res.quantity,
              'requisition', NEW.id, v_res.source_line_id, NEW.reviewed_by,
              v_cost_per_unit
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

    // --- 3. Append-only protection on inventory.lot_lines ----------------
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.block_mutation_of_lot_line()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      BEGIN
        RAISE EXCEPTION 'inventory.lot_lines is append-only -- acquisition cost records cannot be updated or deleted once received';
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_lot_lines_block_mutation
      BEFORE UPDATE OR DELETE ON inventory.lot_lines
      FOR EACH ROW EXECUTE FUNCTION inventory.block_mutation_of_lot_line();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_lot_lines_block_mutation ON inventory.lot_lines;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.block_mutation_of_lot_line();`);

    // Restores the exact pre-this-migration trigger body, verbatim from
    // 1788539000000-InventoryReviewColumns.ts's own up() -- no cost
    // lookup, no new column reference.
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
      ALTER TABLE inventory.stock_ledger
        DROP COLUMN IF EXISTS cost_per_unit_snapshot;
    `);
  }
}
