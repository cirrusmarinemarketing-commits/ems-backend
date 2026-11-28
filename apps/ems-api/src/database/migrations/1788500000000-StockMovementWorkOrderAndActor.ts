// Migration (Job Parts & Operations redesign, Phase 2 — Stock Movement +
// QOH foundation). Implements the approved spec
// (JOB_PARTS_OPERATIONS_IMPLEMENTATION_SPEC.md §7/§8/§18) with the
// corrections locked by the v47-era authorization brief's own "CURRENT
// ARCHITECTURE DECISIONS":
//
//   16. performed_by_team_member_id uses ON DELETE SET NULL, not RESTRICT
//       (overrides the spec's earlier §29 Decision 1 — this migration
//       follows the newer, explicit instruction).
//   17. Actor resolution (User -> Team Member) happens in the backend
//       SERVICE, never inside a trigger. The new
//       `operations.job_parts.issued_by_team_member_id` column exists so
//       JobPartService can resolve-and-write the acting employee BEFORE
//       the UPDATE that fires the bridge trigger below — the trigger only
//       ever COPIES an already-resolved column, it performs no lookup of
//       its own.
//   18. The stock trigger (inventory.apply_stock_movement, unchanged by
//       this migration) remains responsible only for inventory quantity
//       effects.
//
// Four changes:
//   1. inventory.stock_movements gains work_order_id + performed_by_team_member_id
//      (both nullable — plain warehouse receipts/adjustments have no WO,
//      and a caller with no linked employee record still needs to be able
//      to act; ON DELETE SET NULL on both, per decision 16 applied
//      consistently to every new actor/WO reference this phase adds).
//   2. operations.job_parts gains issued_by_team_member_id (same nullable/
//      SET NULL treatment) — the "who physically issued/returned this"
//      employee, mirrors the existing (core.users) issued_by column's
//      "most-recent-actor, not history" semantics; the per-EVENT history
//      still lives correctly in inventory.stock_movements, one row per
//      trigger fire, the same way issued_by already worked before this.
//   3. inventory.items gains chk_items_quantity_on_hand_nonnegative — closes
//      a confirmed gap (no such constraint existed at all) so a lost-update
//      race can never drive physical stock negative; paired with the
//      service-layer atomic-increment fix in this same phase.
//   4. operations.job_parts_stock_movement() is updated to also copy
//      NEW.work_order_id / NEW.issued_by_team_member_id into the
//      inserted stock_movements row — mechanical field propagation, not
//      resolution logic, satisfying decision 17/18 together.
//
// Backfill is additive-only and never guesses: stock_movements.work_order_id
// is only set where a 'job_part'-referenced row's job_parts.work_order_id is
// already known; performed_by_team_member_id is only set where
// hr.team_members.user_id resolves uniquely (it carries its own UNIQUE
// constraint, so this is deterministic, never ambiguous). Anything
// unresolvable stays NULL, per the spec's explicit "do not fabricate" rule
// (JOB_PARTS_OPERATIONS_IMPLEMENTATION_SPEC.md §18 step 2/3, Decision 2's
// "do not guess" instruction reapplied here).
import { MigrationInterface, QueryRunner } from 'typeorm';

export class StockMovementWorkOrderAndActor1788500000000 implements MigrationInterface {
  name = 'StockMovementWorkOrderAndActor1788500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE inventory.stock_movements
        ADD COLUMN work_order_id uuid REFERENCES operations.work_orders(id) ON DELETE SET NULL,
        ADD COLUMN performed_by_team_member_id uuid REFERENCES hr.team_members(id) ON DELETE SET NULL;
      CREATE INDEX idx_stock_movements_work_order_id ON inventory.stock_movements (work_order_id);
      CREATE INDEX idx_stock_movements_performed_by_team_member_id ON inventory.stock_movements (performed_by_team_member_id);

      ALTER TABLE operations.job_parts
        ADD COLUMN issued_by_team_member_id uuid REFERENCES hr.team_members(id) ON DELETE SET NULL;
      CREATE INDEX idx_job_parts_issued_by_team_member_id ON operations.job_parts (issued_by_team_member_id);

      ALTER TABLE inventory.items
        ADD CONSTRAINT chk_items_quantity_on_hand_nonnegative CHECK (quantity_on_hand >= 0);

      -- Backfill: only where provably resolvable, never guessed.
      -- inventory.stock_movements is append-only (trg_stock_movements_append_only
      -- rejects any UPDATE/DELETE outright, unconditionally, regardless of
      -- which columns change) -- this one-time administrative backfill of
      -- the two brand-new, previously-nonexistent columns is the documented
      -- exception (JOB_PARTS_OPERATIONS_IMPLEMENTATION_SPEC.md §18 step 2/3:
      -- "a one-time administrative script run once... not an ongoing write
      -- path"), so the trigger is disabled for the duration of these two
      -- statements only and re-enabled immediately after, still inside this
      -- migration's own transaction.
      ALTER TABLE inventory.stock_movements DISABLE TRIGGER trg_stock_movements_append_only;

      UPDATE inventory.stock_movements sm
      SET work_order_id = jp.work_order_id
      FROM operations.job_parts jp
      WHERE sm.reference_type = 'job_part'
        AND sm.reference_id = jp.id
        AND jp.work_order_id IS NOT NULL
        AND sm.work_order_id IS NULL;

      UPDATE inventory.stock_movements sm
      SET performed_by_team_member_id = tm.id
      FROM hr.team_members tm
      WHERE tm.user_id = sm.performed_by
        AND sm.performed_by_team_member_id IS NULL;

      ALTER TABLE inventory.stock_movements ENABLE TRIGGER trg_stock_movements_append_only;

      -- Mirror the same backfill onto job_parts.issued_by_team_member_id
      -- itself, so a pre-existing row's "most recent actor" is also
      -- populated, not just the historical ledger rows.
      UPDATE operations.job_parts jp
      SET issued_by_team_member_id = tm.id
      FROM hr.team_members tm
      WHERE tm.user_id = jp.issued_by
        AND jp.issued_by_team_member_id IS NULL;

      -- Bridge trigger: now also copies the two new columns. Still pure
      -- field propagation off NEW -- no SELECT/lookup of any kind added.
      CREATE OR REPLACE FUNCTION operations.job_parts_stock_movement()
      RETURNS trigger AS $$
      DECLARE
        issued_delta   numeric(12,3) := NEW.quantity_issued  - OLD.quantity_issued;
        returned_delta numeric(12,3) := NEW.quantity_returned - OLD.quantity_returned;
      BEGIN
        IF NEW.item_id IS NULL THEN
          RETURN NEW;
        END IF;

        IF issued_delta > 0 THEN
          INSERT INTO inventory.stock_movements
            (item_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by, work_order_id, performed_by_team_member_id)
          VALUES (NEW.item_id, 'issue', -issued_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by, NEW.work_order_id, NEW.issued_by_team_member_id);
        END IF;

        IF returned_delta > 0 THEN
          INSERT INTO inventory.stock_movements
            (item_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by, work_order_id, performed_by_team_member_id)
          VALUES (NEW.item_id, 'return', returned_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by, NEW.work_order_id, NEW.issued_by_team_member_id);
        END IF;

        RETURN NEW;
      END; $$ LANGUAGE plpgsql;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION operations.job_parts_stock_movement()
      RETURNS trigger AS $$
      DECLARE
        issued_delta   numeric(12,3) := NEW.quantity_issued  - OLD.quantity_issued;
        returned_delta numeric(12,3) := NEW.quantity_returned - OLD.quantity_returned;
      BEGIN
        IF NEW.item_id IS NULL THEN
          RETURN NEW;
        END IF;

        IF issued_delta > 0 THEN
          INSERT INTO inventory.stock_movements
            (item_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by)
          VALUES (NEW.item_id, 'issue', -issued_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by);
        END IF;

        IF returned_delta > 0 THEN
          INSERT INTO inventory.stock_movements
            (item_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by)
          VALUES (NEW.item_id, 'return', returned_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by);
        END IF;

        RETURN NEW;
      END; $$ LANGUAGE plpgsql;

      ALTER TABLE inventory.items DROP CONSTRAINT IF EXISTS chk_items_quantity_on_hand_nonnegative;

      DROP INDEX IF EXISTS operations.idx_job_parts_issued_by_team_member_id;
      ALTER TABLE operations.job_parts DROP COLUMN IF EXISTS issued_by_team_member_id;

      DROP INDEX IF EXISTS inventory.idx_stock_movements_performed_by_team_member_id;
      DROP INDEX IF EXISTS inventory.idx_stock_movements_work_order_id;
      ALTER TABLE inventory.stock_movements DROP COLUMN IF EXISTS performed_by_team_member_id;
      ALTER TABLE inventory.stock_movements DROP COLUMN IF EXISTS work_order_id;
    `);
  }
}
