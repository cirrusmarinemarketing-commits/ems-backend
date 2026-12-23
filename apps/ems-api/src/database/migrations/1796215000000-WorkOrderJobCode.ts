import { MigrationInterface, QueryRunner } from 'typeorm';

// Job Code = vessel abbreviation + job system code + job action code + per-vessel running number (01..99, then 100+).
// Stored without '#'. Existing rows are backfilled in creation order per vessel; rows with no vessel abbreviation stay NULL.
export class WorkOrderJobCode1796215000000 implements MigrationInterface {
  name = 'WorkOrderJobCode1796215000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
CREATE TABLE operations.work_order_job_code_counters (
    vessel_id uuid PRIMARY KEY REFERENCES projects.vessels(id) ON DELETE CASCADE,
    last_seq  integer NOT NULL CHECK (last_seq >= 0)
);
`);

    // Backfill existing Work Orders per vessel in creation order.
    await queryRunner.query(`
WITH ranked AS (
    SELECT wo.id, p.vessel_id,
           upper(btrim(v.vessel_abbreviation)) AS abbr,
           COALESCE(js.code, 0) AS system_code,
           COALESCE(ja.code, 0) AS action_code,
           row_number() OVER (PARTITION BY p.vessel_id ORDER BY wo.created_at, wo.id) AS seq
    FROM operations.work_orders wo
    JOIN projects.projects p ON p.id = wo.project_id
    JOIN projects.vessels v ON v.id = p.vessel_id
    LEFT JOIN operations.job_systems js ON js.id = wo.job_system_id
    LEFT JOIN operations.job_actions ja ON ja.id = wo.job_action_id
    WHERE wo.job_code IS NULL AND btrim(COALESCE(v.vessel_abbreviation, '')) <> ''
)
UPDATE operations.work_orders wo
SET job_code = r.abbr || r.system_code::text || r.action_code::text ||
        (CASE WHEN r.seq < 100 THEN lpad(r.seq::text, 2, '0') ELSE r.seq::text END)
FROM ranked r
WHERE wo.id = r.id;

INSERT INTO operations.work_order_job_code_counters (vessel_id, last_seq)
SELECT p.vessel_id, count(*)
FROM operations.work_orders wo
JOIN projects.projects p ON p.id = wo.project_id
WHERE wo.job_code IS NOT NULL AND p.vessel_id IS NOT NULL
GROUP BY p.vessel_id;
`);

    await queryRunner.query(`
CREATE UNIQUE INDEX idx_work_orders_job_code ON operations.work_orders (job_code) WHERE job_code IS NOT NULL;
`);

    // Generate the code on INSERT when the caller did not supply one.
    await queryRunner.query(`
CREATE FUNCTION operations.work_orders_generate_job_code() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_vessel uuid;
    v_abbr   text;
    v_system integer;
    v_action integer;
    v_seq    integer;
BEGIN
    SELECT p.vessel_id, upper(btrim(v.vessel_abbreviation)) INTO v_vessel, v_abbr
    FROM projects.projects p
    JOIN projects.vessels v ON v.id = p.vessel_id
    WHERE p.id = NEW.project_id;

    IF v_vessel IS NULL OR COALESCE(v_abbr, '') = '' THEN
        RETURN NEW;
    END IF;

    SELECT code INTO v_system FROM operations.job_systems WHERE id = NEW.job_system_id;
    SELECT code INTO v_action FROM operations.job_actions WHERE id = NEW.job_action_id;

    INSERT INTO operations.work_order_job_code_counters AS c (vessel_id, last_seq)
    VALUES (v_vessel, 1)
    ON CONFLICT (vessel_id) DO UPDATE SET last_seq = c.last_seq + 1
    RETURNING last_seq INTO v_seq;

    NEW.job_code := v_abbr || COALESCE(v_system, 0)::text || COALESCE(v_action, 0)::text ||
        (CASE WHEN v_seq < 100 THEN lpad(v_seq::text, 2, '0') ELSE v_seq::text END);
    RETURN NEW;
END $$;

CREATE TRIGGER trg_work_orders_generate_job_code
    BEFORE INSERT ON operations.work_orders
    FOR EACH ROW WHEN (NEW.job_code IS NULL)
    EXECUTE FUNCTION operations.work_orders_generate_job_code();
`);
  }

  // Before this migration every job_code was NULL and no API could write it, so clearing them all is a true revert.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_work_orders_generate_job_code ON operations.work_orders;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS operations.work_orders_generate_job_code();`);
    await queryRunner.query(`DROP INDEX IF EXISTS operations.idx_work_orders_job_code;`);
    await queryRunner.query(`UPDATE operations.work_orders SET job_code = NULL;`);
    await queryRunner.query(`DROP TABLE IF EXISTS operations.work_order_job_code_counters;`);
  }
}
