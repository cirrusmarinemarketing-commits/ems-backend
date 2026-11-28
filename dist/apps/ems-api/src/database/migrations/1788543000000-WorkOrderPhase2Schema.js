"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkOrderPhase2Schema1788543000000 = void 0;
// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 1, File A: five independent schema changes bundled into one file,
// exactly as grouped in the task text.
//
// (b) Before writing this, the task required checking (read-only) that no
// row in projects.vessels has a non-null owner_name. Checked live:
// `SELECT count(*) FROM projects.vessels WHERE owner_name IS NOT NULL` = 0.
// Safe to drop -- no data loss, confirmed before writing this file, not
// assumed.
//
// (f) Work-order numbering: the task asked me to inspect existing
// document-numbering approaches and mirror one if it fits. Two exist --
// sales.quotations' per-company-code, date-prefixed scheme (advisory lock +
// max-lookup inside the insert transaction) and inventory.lots' plain
// SEQUENCE-fed DEFAULT (lot_no, e.g. LOT-000001 -- atomic by Postgres's own
// guarantee, no lock needed). Work orders have no company-code or
// date-prefix requirement anywhere in the task text, so the quotations
// scheme doesn't map cleanly; the lot_no mechanism does. Asked you directly
// which to mirror (same kind of decision Round 10's lot-number-format
// question was) -- you chose the sequence approach. Database object this
// needs, as Part 1f asked to be told explicitly: a new sequence,
// operations.work_order_number_seq, feeding a DEFAULT on
// operations.work_orders.number of ('WO-' || lpad(nextval(...)::text, 6,
// '0')) -- e.g. WO-000001. This does not change the existing /work-orders
// POST route's behavior: CreateWorkOrderDto.number is still required there,
// so that route always supplies an explicit value and the new DEFAULT never
// fires for it; the DEFAULT only applies when a caller's INSERT omits the
// column, which only the new nested-create path (Part 2) does.
class WorkOrderPhase2Schema1788543000000 {
    constructor() {
        this.name = 'WorkOrderPhase2Schema1788543000000';
    }
    async up(queryRunner) {
        // (a)
        await queryRunner.query(`ALTER TABLE projects.projects ADD COLUMN owner_name text;`);
        // (b)
        await queryRunner.query(`ALTER TABLE projects.vessels DROP COLUMN owner_name;`);
        // (c)
        await queryRunner.query(`
      CREATE TABLE operations.work_types (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code integer NOT NULL UNIQUE,
        name text NOT NULL UNIQUE,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);
        await queryRunner.query(`
      CREATE TRIGGER trg_work_types_set_updated_at
      BEFORE UPDATE ON operations.work_types
      FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();
    `);
        // (d)
        await queryRunner.query(`
      INSERT INTO operations.work_types (code, name) VALUES
        (0, 'Others'),
        (1, 'Electrical/Electronic'),
        (2, 'Generator/Power'),
        (3, 'Water Maker'),
        (4, 'Plumbing'),
        (5, 'Cooling'),
        (6, 'Cleaning'),
        (7, 'Engine Room/Pumps/Auxiliary');
    `);
        // (e)
        await queryRunner.query(`
      ALTER TABLE operations.work_orders
        ADD COLUMN work_type_id uuid REFERENCES operations.work_types(id) ON DELETE RESTRICT;
    `);
        // (f)
        await queryRunner.query(`CREATE SEQUENCE operations.work_order_number_seq;`);
        await queryRunner.query(`
      ALTER TABLE operations.work_orders
        ALTER COLUMN number SET DEFAULT ('WO-' || lpad(nextval('operations.work_order_number_seq')::text, 6, '0'));
    `);
    }
    async down(queryRunner) {
        // Reverse (f) first -- the DEFAULT expression must be dropped before
        // the sequence it calls nextval() on, or DROP SEQUENCE fails with a
        // dependency error (same order InventoryLotsAndSuppliers's own down()
        // already uses for lot_no_seq).
        await queryRunner.query(`ALTER TABLE operations.work_orders ALTER COLUMN number DROP DEFAULT;`);
        await queryRunner.query(`DROP SEQUENCE operations.work_order_number_seq;`);
        // Reverse (e)
        await queryRunner.query(`ALTER TABLE operations.work_orders DROP COLUMN work_type_id;`);
        // Reverse (d)+(c) -- dropping the table removes the seeded rows too;
        // no separate DELETE needed.
        await queryRunner.query(`DROP TABLE operations.work_types;`);
        // Reverse (b) -- re-adds the column empty. Honestly reversible with no
        // data loss, because (b) was only applied after confirming live that
        // every row's owner_name was already NULL -- there was never any data
        // to restore.
        await queryRunner.query(`ALTER TABLE projects.vessels ADD COLUMN owner_name text;`);
        // Reverse (a)
        await queryRunner.query(`ALTER TABLE projects.projects DROP COLUMN owner_name;`);
    }
}
exports.WorkOrderPhase2Schema1788543000000 = WorkOrderPhase2Schema1788543000000;
