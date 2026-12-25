import { MigrationInterface, QueryRunner } from 'typeorm';

// Lets a technician hold several open Work Sessions at once (one per target).
// Replaces "one open session per user" with "one open session per user per
// target". chk_work_sessions_one_target guarantees exactly one of the four
// target columns is non-null, so COALESCE of them is that row's target id.
export class WorkSessionsOpenPerTarget1796217000000 implements MigrationInterface {
  name = 'WorkSessionsOpenPerTarget1796217000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DROP INDEX hr.idx_work_sessions_one_open_per_employee;
CREATE UNIQUE INDEX idx_work_sessions_one_open_per_target
    ON hr.work_sessions (user_id, COALESCE(project_id, work_order_id, scheduled_job_id, task_id))
    WHERE check_out_at IS NULL;
`);
  }

  // Fails (unique violation) if any user still has more than one open session;
  // those must be checked out first.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DROP INDEX hr.idx_work_sessions_one_open_per_target;
CREATE UNIQUE INDEX idx_work_sessions_one_open_per_employee ON hr.work_sessions (user_id) WHERE check_out_at IS NULL;
`);
  }
}
