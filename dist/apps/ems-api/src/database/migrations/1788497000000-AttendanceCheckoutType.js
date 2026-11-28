"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AttendanceCheckoutType1788497000000 = void 0;
// [Forgot-to-clock-out handling] "Mark the checkout as automatic/adjusted
// so HR can distinguish it from a real manual checkout." hr.clock_attendance
// had no field for this. Minimal addition: a nullable enum column, only
// ever set on clock_out rows going forward -- 'manual' for a real checkout
// at the actual time the employee pressed the button, 'auto_adjusted' for
// one the system closed on the employee's behalf using that day's
// configured standard end time because they never actually pressed it.
// Existing clock_out rows are left NULL, not backfilled to 'manual' --
// hr.clock_attendance is append-only (trg_clock_attendance_append_only
// rejects UPDATE, confirmed live: a backfill UPDATE here fails the exact
// same way any other mutation attempt would), which this migration
// deliberately does not bypass. NULL reads correctly as "predates this
// feature," not as "unknown whether manual or auto" -- every row from
// before this migration WAS a real manual checkout, by definition, since
// auto-adjustment didn't exist yet.
class AttendanceCheckoutType1788497000000 {
    constructor() {
        this.name = 'AttendanceCheckoutType1788497000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      CREATE TYPE hr.checkout_type AS ENUM ('manual', 'auto_adjusted');
      ALTER TABLE hr.clock_attendance ADD COLUMN checkout_type hr.checkout_type;
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE hr.clock_attendance DROP COLUMN IF EXISTS checkout_type;
      DROP TYPE IF EXISTS hr.checkout_type;
    `);
    }
}
exports.AttendanceCheckoutType1788497000000 = AttendanceCheckoutType1788497000000;
