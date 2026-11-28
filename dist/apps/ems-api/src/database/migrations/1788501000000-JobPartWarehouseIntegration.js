"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.JobPartWarehouseIntegration1788501000000 = void 0;
class JobPartWarehouseIntegration1788501000000 {
    constructor() {
        this.name = 'JobPartWarehouseIntegration1788501000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE operations.job_parts
        ADD COLUMN warehouse_id uuid REFERENCES inventory.warehouses(id) ON DELETE SET NULL;
      CREATE INDEX idx_job_parts_warehouse_id ON operations.job_parts (warehouse_id);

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
          INSERT INTO inventory.stock_ledger
            (item_id, warehouse_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by, work_order_id, performed_by_team_member_id)
          VALUES (NEW.item_id, NEW.warehouse_id, 'issue', -issued_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by, NEW.work_order_id, NEW.issued_by_team_member_id);
        END IF;

        IF returned_delta > 0 THEN
          INSERT INTO inventory.stock_ledger
            (item_id, warehouse_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by, work_order_id, performed_by_team_member_id)
          VALUES (NEW.item_id, NEW.warehouse_id, 'return', returned_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by, NEW.work_order_id, NEW.issued_by_team_member_id);
        END IF;

        RETURN NEW;
      END; $$ LANGUAGE plpgsql;
    `);
    }
    async down(queryRunner) {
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
          INSERT INTO inventory.stock_ledger
            (item_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by, work_order_id, performed_by_team_member_id)
          VALUES (NEW.item_id, 'issue', -issued_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by, NEW.work_order_id, NEW.issued_by_team_member_id);
        END IF;

        IF returned_delta > 0 THEN
          INSERT INTO inventory.stock_ledger
            (item_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by, work_order_id, performed_by_team_member_id)
          VALUES (NEW.item_id, 'return', returned_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by, NEW.work_order_id, NEW.issued_by_team_member_id);
        END IF;

        RETURN NEW;
      END; $$ LANGUAGE plpgsql;

      DROP INDEX IF EXISTS operations.idx_job_parts_warehouse_id;
      ALTER TABLE operations.job_parts DROP COLUMN IF EXISTS warehouse_id;
    `);
    }
}
exports.JobPartWarehouseIntegration1788501000000 = JobPartWarehouseIntegration1788501000000;
