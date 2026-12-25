import { MigrationInterface, QueryRunner } from 'typeorm';

// Adds action values 'payment' and 'fulfill' for sales.payment / sales.fulfill (unique (module_id, action); same split as SalesReviseAction1788530000000)
export class SalesPaymentFulfillActions1796220500000 implements MigrationInterface {
  name = 'SalesPaymentFulfillActions1796220500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE core.permission_action ADD VALUE IF NOT EXISTS 'payment';`);
    await queryRunner.query(`ALTER TYPE core.permission_action ADD VALUE IF NOT EXISTS 'fulfill';`);
  }

  public async down(): Promise<void> {
    // Postgres has no DROP VALUE for enums; left in place like SalesReviseAction1788530000000
  }
}
