import { MigrationInterface, QueryRunner } from 'typeorm';

export class RequisitionWorkOrderAssociation1796194000000 implements MigrationInterface {
  name = 'RequisitionWorkOrderAssociation1796194000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE inventory.requisitions
        ADD COLUMN work_order_id uuid NULL;
    `);
    await queryRunner.query(`
      ALTER TABLE inventory.requisitions
        ADD CONSTRAINT fk_requisitions_work_order
        FOREIGN KEY (work_order_id)
        REFERENCES operations.work_orders(id)
        ON DELETE SET NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX idx_requisitions_work_order_id
        ON inventory.requisitions(work_order_id);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS inventory.idx_requisitions_work_order_id;`);
    await queryRunner.query(`
      ALTER TABLE inventory.requisitions
        DROP CONSTRAINT IF EXISTS fk_requisitions_work_order;
    `);
    await queryRunner.query(`ALTER TABLE inventory.requisitions DROP COLUMN IF EXISTS work_order_id;`);
  }
}
