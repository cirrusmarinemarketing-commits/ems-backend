import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Implementation Task -- Add `container_only`
// Inventory Return Policy"), Section 3.1: adds the new value to the
// existing inventory.return_policy enum. Split into its own migration,
// run and committed before the value is ever referenced by
// 1796191000000-ContainerOnlyReturnTrigger.ts's trigger function body --
// same precedent as 1788530000000-SalesReviseAction.ts and
// 1788486000000-EmployeeWorkManagementAndPayroll.ts already established
// in this codebase: `ALTER TYPE ... ADD VALUE` cannot run in the same
// transaction as a statement that uses the new value, and TypeORM runs
// each migration in its own transaction by default (confirmed: no
// migrationsTransactionMode override in data-source.ts).
//
// Preserves every existing value ('full', 'partial', 'none') and every
// existing row unchanged -- purely additive.
export class ContainerOnlyReturnPolicyEnum1796190000000 implements MigrationInterface {
  name = 'ContainerOnlyReturnPolicyEnum1796190000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE inventory.return_policy ADD VALUE IF NOT EXISTS 'container_only';`);
  }

  public async down(): Promise<void> {
    // Postgres has no `DROP VALUE` for enums -- removing one requires
    // recreating the whole type (dropping and recreating
    // inventory.return_policy with every column that uses it converted
    // first), which is unsafe to attempt generically in down() without
    // knowing every inventory.items row safely lacks 'container_only'.
    // Same documented no-op convention as
    // 1788530000000-SalesReviseAction.ts's own down(). If
    // `container_only` is ever fully decommissioned, reverting this enum
    // value is a deliberate, separate, manually-reviewed operation.
  }
}
