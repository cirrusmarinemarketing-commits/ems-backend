import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Fix Container-Only Return Condition Handling"): the
// immediately preceding migration (1796192000000-ContainerOnlyPartialReturnBehavior)
// credited stock for a container_only return regardless of the submitted
// `condition` (`good`/`damaged`/`lost` all posted the same stock_ledger
// row). This is now a confirmed-wrong business decision, corrected here.
// Layered on top of 1796192000000 (same "fresh CREATE OR REPLACE
// FUNCTION, new migration" convention this function has used for every
// prior change -- see that migration's own top comment for the full
// precedent chain) -- not an edit to any shipped migration file.
// `none`/`full`/`partial` are untouched -- both IF/ELSIF chains' own arms
// for those policies are byte-for-byte identical to 1796192000000's
// version; the partial-return quantity rules for container_only
// (Section 2 of this task) are also untouched -- only the stock-effect
// chain changes.
//
// --- What actually changes, and why it is a deletion, not new logic ---
// claude_prompt.txt's required behavior per condition:
//   good:    credit the actual returned quantity, exactly once.
//   damaged: do NOT credit immediately; reuse the EXISTING damaged_items
//            quarantine mechanism and its existing markGood()/deactivate()
//            resolution workflow (DamagedItemsService) verbatim.
//   lost:    no stock_ledger entry, no damaged_items record, remark
//            preserved on return_lines.remark (already true, untouched).
// This is already EXACTLY what the pre-existing, generic condition-based
// chain does for every other policy (full/partial/none) -- confirmed by
// reading 1796187000000-ReturnConditionAndDamagedItems and
// DamagedItemsService.markGood()/deactivate() directly: neither reads or
// branches on return_policy at all, so the damaged-item lifecycle is
// already policy-agnostic and requires zero new code to "reuse" for
// container_only. The correct fix is therefore to DELETE the
// container_only-specific `IF v_policy = 'container_only' THEN ... END
// IF;` stock-effect branch 1796192000000 added (which pre-empted the
// generic chain for this one policy), so container_only falls through to
// the exact same `IF v_line.condition = 'good' ELSIF 'damaged' ELSE
// (lost) END IF;` chain full/partial/none already use, unconditionally --
// not a new mechanism invented for this policy, exactly as claude_prompt.txt
// §3's "do not invent a new damaged-item workflow specifically for
// container_only" and "do not assume creating a damaged_items record
// alone completes the workflow" require (the quarantine row this now
// creates is resolved later via the same, already-existing, already-
// tested markGood()/deactivate() application-level methods -- not
// duplicated or re-implemented here).
//
// --- Why this satisfies "good: credit only the actual returned
// quantity, never the issued quantity" ---
// Not a new guarantee to add -- the generic 'good' arm already inserts
// `v_line.quantity` (the real, submitted amount), never
// `v_line.requisition_quantity` (the issued amount), for every policy
// that reaches it, and always has (confirmed in 1796187000000's own
// body). container_only now simply reaches this same arm.
//
// --- Why the quantity-validation IF/ELSIF chain (a SEPARATE chain from
// the stock-effect one, earlier in the same loop) is untouched ---
// claude_prompt.txt §2 explicitly lists "do not change" for every
// partial-return/outstanding-settlement rule 1796192000000 introduced;
// those all live in the quantity-validation chain, not the stock-effect
// chain this migration changes. Confirmed by diffing this function
// against 1796192000000's version: the only textual difference between
// the two function bodies is the removal of the one
// `IF v_policy = 'container_only' THEN ... END IF;` block that used to
// precede the condition-based chain.
export class ContainerOnlyConditionHandlingFix1796193000000 implements MigrationInterface {
  name = 'ContainerOnlyConditionHandlingFix1796193000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.returns_on_status_change()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_line record;
        v_policy inventory.return_policy;
        v_is_active boolean;
        v_requisitioned numeric;
        v_already_returned numeric;
        v_credit_lot_id uuid;
        v_damaged_item_id uuid;
        v_auto_marker text := '[AUTO-WITHHELD]';
        v_auto_message text;
      BEGIN
        IF NEW.status = OLD.status THEN
          RETURN NEW;
        END IF;

        IF NEW.status = 'approved' THEN
          IF now() > OLD.expires_at THEN
            RAISE EXCEPTION 'Cannot approve a return after its 24-hour expiry';
          END IF;

          FOR v_line IN
            SELECT rtl.id, rtl.requisition_line_id, rtl.quantity, rtl.condition, rtl.remark,
                   rl.part_id, rl.quantity AS requisition_quantity
            FROM inventory.return_lines rtl
            JOIN inventory.requisition_lines rl ON rl.id = rtl.requisition_line_id
            WHERE rtl.return_id = NEW.id
          LOOP
            SELECT return_policy, is_active INTO v_policy, v_is_active
            FROM inventory.items WHERE id = v_line.part_id;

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
            ELSIF v_policy = 'container_only' THEN
              IF v_already_returned > 0 THEN
                RAISE EXCEPTION 'This part''s container return obligation has already been settled by a prior approved return';
              ELSIF v_line.quantity > v_line.requisition_quantity THEN
                RAISE EXCEPTION 'Container return quantity cannot exceed the issued quantity';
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

            -- claude_prompt.txt ("Fix Container-Only Return Condition
            -- Handling"): this chain is now unconditional on v_policy --
            -- container_only reuses exactly this same, pre-existing,
            -- policy-agnostic condition-based chain, same as
            -- full/partial/none. No separate container_only branch
            -- precedes it any more.
            IF v_line.condition = 'good' THEN
              IF v_is_active THEN
                INSERT INTO inventory.stock_ledger (
                  part_id, lot_id, movement_type, quantity,
                  source_document_type, source_document_id, source_document_line_id, actor
                ) VALUES (
                  v_line.part_id, v_credit_lot_id, 'return', v_line.quantity,
                  'return', NEW.id, v_line.id, NEW.reviewed_by
                );
              ELSE
                v_auto_message := v_auto_marker || ' Stock credit withheld at approval: part ' || v_line.part_id::text ||
                  ' is deactivated (is_active = false). No stock_ledger credit was posted for this return line.';

                IF v_line.remark IS NULL OR position(v_auto_marker IN v_line.remark) = 0 THEN
                  UPDATE inventory.return_lines
                  SET remark = CASE
                    WHEN v_line.remark IS NULL OR btrim(v_line.remark) = '' THEN v_auto_message
                    ELSE v_line.remark || E'\n\n' || v_auto_message
                  END
                  WHERE id = v_line.id;
                END IF;
              END IF;
            ELSIF v_line.condition = 'damaged' THEN
              INSERT INTO inventory.damaged_items (
                return_line_id, part_id, lot_id, quantity, remark, status, created_by
              ) VALUES (
                v_line.id, v_line.part_id, v_credit_lot_id, v_line.quantity, v_line.remark, 'damaged', NEW.reviewed_by
              )
              RETURNING id INTO v_damaged_item_id;

              INSERT INTO inventory.damaged_item_status_history (
                damaged_item_id, from_status, to_status, changed_by
              ) VALUES (
                v_damaged_item_id, NULL, 'damaged', NEW.reviewed_by
              );
            ELSE
              NULL;
            END IF;
          END LOOP;
        END IF;

        RETURN NEW;
      END;
      $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restores exactly 1796192000000's version of this function -- one
    // layer back, not all the way to the original -- same "unwind one
    // layer" convention every prior migration touching this function has
    // already used. After this down() alone, a container_only return
    // with condition = 'damaged'/'lost' would revert to being credited
    // to stock immediately (1796192000000's now-confirmed-wrong
    // behavior) -- a correctness regression for any container_only
    // return approved under this migration's behavior, not a clean
    // rollback; reverting this feature fully is intentionally a manual,
    // separate decision, consistent with every prior migration in this
    // chain.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.returns_on_status_change()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_line record;
        v_policy inventory.return_policy;
        v_is_active boolean;
        v_requisitioned numeric;
        v_already_returned numeric;
        v_credit_lot_id uuid;
        v_damaged_item_id uuid;
        v_auto_marker text := '[AUTO-WITHHELD]';
        v_auto_message text;
      BEGIN
        IF NEW.status = OLD.status THEN
          RETURN NEW;
        END IF;

        IF NEW.status = 'approved' THEN
          IF now() > OLD.expires_at THEN
            RAISE EXCEPTION 'Cannot approve a return after its 24-hour expiry';
          END IF;

          FOR v_line IN
            SELECT rtl.id, rtl.requisition_line_id, rtl.quantity, rtl.condition, rtl.remark,
                   rl.part_id, rl.quantity AS requisition_quantity
            FROM inventory.return_lines rtl
            JOIN inventory.requisition_lines rl ON rl.id = rtl.requisition_line_id
            WHERE rtl.return_id = NEW.id
          LOOP
            SELECT return_policy, is_active INTO v_policy, v_is_active
            FROM inventory.items WHERE id = v_line.part_id;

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
            ELSIF v_policy = 'container_only' THEN
              IF v_already_returned > 0 THEN
                RAISE EXCEPTION 'This part''s container return obligation has already been settled by a prior approved return';
              ELSIF v_line.quantity > v_line.requisition_quantity THEN
                RAISE EXCEPTION 'Container return quantity cannot exceed the issued quantity';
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

            IF v_policy = 'container_only' THEN
              IF v_is_active THEN
                INSERT INTO inventory.stock_ledger (
                  part_id, lot_id, movement_type, quantity,
                  source_document_type, source_document_id, source_document_line_id, actor
                ) VALUES (
                  v_line.part_id, v_credit_lot_id, 'return', v_line.quantity,
                  'return', NEW.id, v_line.id, NEW.reviewed_by
                );
              ELSE
                v_auto_message := v_auto_marker || ' Stock credit withheld at approval: part ' || v_line.part_id::text ||
                  ' is deactivated (is_active = false). No stock_ledger credit was posted for this return line.';

                IF v_line.remark IS NULL OR position(v_auto_marker IN v_line.remark) = 0 THEN
                  UPDATE inventory.return_lines
                  SET remark = CASE
                    WHEN v_line.remark IS NULL OR btrim(v_line.remark) = '' THEN v_auto_message
                    ELSE v_line.remark || E'\n\n' || v_auto_message
                  END
                  WHERE id = v_line.id;
                END IF;
              END IF;
            ELSIF v_line.condition = 'good' THEN
              IF v_is_active THEN
                INSERT INTO inventory.stock_ledger (
                  part_id, lot_id, movement_type, quantity,
                  source_document_type, source_document_id, source_document_line_id, actor
                ) VALUES (
                  v_line.part_id, v_credit_lot_id, 'return', v_line.quantity,
                  'return', NEW.id, v_line.id, NEW.reviewed_by
                );
              ELSE
                v_auto_message := v_auto_marker || ' Stock credit withheld at approval: part ' || v_line.part_id::text ||
                  ' is deactivated (is_active = false). No stock_ledger credit was posted for this return line.';

                IF v_line.remark IS NULL OR position(v_auto_marker IN v_line.remark) = 0 THEN
                  UPDATE inventory.return_lines
                  SET remark = CASE
                    WHEN v_line.remark IS NULL OR btrim(v_line.remark) = '' THEN v_auto_message
                    ELSE v_line.remark || E'\n\n' || v_auto_message
                  END
                  WHERE id = v_line.id;
                END IF;
              END IF;
            ELSIF v_line.condition = 'damaged' THEN
              INSERT INTO inventory.damaged_items (
                return_line_id, part_id, lot_id, quantity, remark, status, created_by
              ) VALUES (
                v_line.id, v_line.part_id, v_credit_lot_id, v_line.quantity, v_line.remark, 'damaged', NEW.reviewed_by
              )
              RETURNING id INTO v_damaged_item_id;

              INSERT INTO inventory.damaged_item_status_history (
                damaged_item_id, from_status, to_status, changed_by
              ) VALUES (
                v_damaged_item_id, NULL, 'damaged', NEW.reviewed_by
              );
            ELSE
              NULL;
            END IF;
          END LOOP;
        END IF;

        RETURN NEW;
      END;
      $$;
    `);
  }
}
