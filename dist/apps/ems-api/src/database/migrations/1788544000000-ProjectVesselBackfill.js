"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProjectVesselBackfill1788544000000 = void 0;
// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 1, File B: for every existing projects.projects row with
// vessel_id IS NULL, create one projects.vessels row (name = the
// project's own name, created_by = the project's own created_by, no
// owner name set) and point that project's vessel_id at it. No other
// column of projects.projects is touched.
//
// How down() safely undoes exactly these rows and nothing else: a small
// bookkeeping table (projects.project_vessel_backfill_1788544000000,
// created and dropped entirely within this file) records exactly which
// (project_id, vessel_id) pairs THIS migration created, as it creates
// them, inside an explicit PL/pgSQL loop (not an INSERT...SELECT...
// RETURNING, which would require relying on row-order correspondence
// between the SELECT and the RETURNING clause across a CTE chain -- not
// something I wanted to depend on for a precise, auditable undo). down()
// then, for each recorded pair, nulls that exact project's vessel_id ONLY
// IF it still equals the exact vessel this migration set it to (so a
// project a human has since repointed to a different vessel is left
// alone), then deletes that exact vessel row (which would itself fail
// with a clean FK-restrict error if some OTHER project has since been
// pointed at it -- a safe failure, not a silent one, since that would mean
// the vessel is no longer "only this migration's," and deleting it would
// orphan that other project). The bookkeeping table is dropped at the end
// of down().
class ProjectVesselBackfill1788544000000 {
    constructor() {
        this.name = 'ProjectVesselBackfill1788544000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      CREATE TABLE projects.project_vessel_backfill_1788544000000 (
        project_id uuid PRIMARY KEY,
        vessel_id uuid NOT NULL
      );
    `);
        await queryRunner.query(`
      DO $$
      DECLARE
        r record;
        v_vessel_id uuid;
      BEGIN
        FOR r IN SELECT id, name, created_by FROM projects.projects WHERE vessel_id IS NULL
        LOOP
          INSERT INTO projects.vessels (name, created_by)
          VALUES (r.name, r.created_by)
          RETURNING id INTO v_vessel_id;

          UPDATE projects.projects SET vessel_id = v_vessel_id WHERE id = r.id;

          INSERT INTO projects.project_vessel_backfill_1788544000000 (project_id, vessel_id)
          VALUES (r.id, v_vessel_id);
        END LOOP;
      END $$;
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      DO $$
      DECLARE
        r record;
      BEGIN
        FOR r IN SELECT project_id, vessel_id FROM projects.project_vessel_backfill_1788544000000
        LOOP
          UPDATE projects.projects SET vessel_id = NULL
          WHERE id = r.project_id AND vessel_id = r.vessel_id;

          DELETE FROM projects.vessels WHERE id = r.vessel_id;
        END LOOP;
      END $$;
    `);
        await queryRunner.query(`DROP TABLE projects.project_vessel_backfill_1788544000000;`);
    }
}
exports.ProjectVesselBackfill1788544000000 = ProjectVesselBackfill1788544000000;
