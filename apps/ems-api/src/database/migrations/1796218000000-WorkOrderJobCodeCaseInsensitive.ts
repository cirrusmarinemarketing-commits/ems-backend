import { MigrationInterface, QueryRunner } from 'typeorm';

// Job Code uniqueness becomes case-insensitive and ignores blank values.
// up() fails with a unique violation if two existing codes differ only by case.
export class WorkOrderJobCodeCaseInsensitive1796218000000 implements MigrationInterface {
  name = 'WorkOrderJobCodeCaseInsensitive1796218000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DROP INDEX operations.idx_work_orders_job_code;
CREATE UNIQUE INDEX idx_work_orders_job_code ON operations.work_orders (upper(job_code))
    WHERE job_code IS NOT NULL AND job_code <> '';
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DROP INDEX operations.idx_work_orders_job_code;
CREATE UNIQUE INDEX idx_work_orders_job_code ON operations.work_orders (job_code) WHERE job_code IS NOT NULL;
`);
  }
}
