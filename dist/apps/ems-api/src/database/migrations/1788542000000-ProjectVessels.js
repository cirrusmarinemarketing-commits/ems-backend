"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProjectVessels1788542000000 = void 0;
// claude_prompt.txt ("Phase 1 of a new ship-repair project system"), Task 1:
// a new projects.vessels table (one row per vessel), plus four nullable
// columns on the existing projects.projects so a project can optionally
// name a vessel and record berth arrival/departure dates and a port.
// Existing rows are unaffected -- all four new columns default to NULL,
// and nothing about projects.name/client_id/priority/status or any
// existing column or enum is touched.
class ProjectVessels1788542000000 {
    constructor() {
        this.name = 'ProjectVessels1788542000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      CREATE TABLE projects.vessels (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text NOT NULL,
        owner_name text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        created_by uuid NOT NULL REFERENCES core.users(id)
      );
    `);
        await queryRunner.query(`
      CREATE TRIGGER trg_vessels_set_updated_at
      BEFORE UPDATE ON projects.vessels
      FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();
    `);
        await queryRunner.query(`
      ALTER TABLE projects.projects
        ADD COLUMN vessel_id uuid REFERENCES projects.vessels(id) ON DELETE RESTRICT,
        ADD COLUMN berth_arrival_date date,
        ADD COLUMN berth_departure_date date,
        ADD COLUMN port_name text;
    `);
        await queryRunner.query(`
      ALTER TABLE projects.projects
        ADD CONSTRAINT chk_projects_berth_departure_after_arrival
        CHECK (berth_departure_date IS NULL OR berth_arrival_date IS NULL OR berth_departure_date >= berth_arrival_date);
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`ALTER TABLE projects.projects DROP CONSTRAINT chk_projects_berth_departure_after_arrival;`);
        await queryRunner.query(`
      ALTER TABLE projects.projects
        DROP COLUMN vessel_id,
        DROP COLUMN berth_arrival_date,
        DROP COLUMN berth_departure_date,
        DROP COLUMN port_name;
    `);
        await queryRunner.query(`DROP TABLE projects.vessels;`);
    }
}
exports.ProjectVessels1788542000000 = ProjectVessels1788542000000;
