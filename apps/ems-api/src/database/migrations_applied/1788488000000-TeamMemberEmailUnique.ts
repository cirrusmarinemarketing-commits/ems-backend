// Phase 1 (Employee Management / Onboarding): hr.team_members had no unique
// business key besides its uuid primary key. email is the closest thing to
// a natural employee identifier, so a partial unique index (NULLs allowed,
// since email is optional) is what makes "duplicate employee identifier is
// rejected" a real, DB-enforced guarantee -- not just an application check.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class TeamMemberEmailUnique1788488000000 implements MigrationInterface {
  name = 'TeamMemberEmailUnique1788488000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE UNIQUE INDEX idx_team_members_email_unique ON hr.team_members (email) WHERE email IS NOT NULL;`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS hr.idx_team_members_email_unique;`);
  }
}
