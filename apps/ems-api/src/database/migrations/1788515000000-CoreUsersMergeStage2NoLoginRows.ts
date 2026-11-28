// Stage 2 of merging hr.team_members into core.users (per claude_prompt.txt
// / PROGRESS_LOG.md v17-v19). Gives every employee who has no login a
// `core.users` row of their own, reusing their `team_members.id` as that
// row's id (per the decision already taken: a person with both rows keeps
// their `users.id`; a person with no login keeps `team_members.id`).
//
// Pre-flight checks run against the live DB before writing this file (see
// PROGRESS_LOG.md v20 for the exact queries and results):
//   (a) no hr.team_members.id (user_id IS NULL) already exists as a
//       core.users.id -- 0 rows.
//   (b) no hr.team_members.email (user_id IS NULL) matches, case-
//       insensitively, an existing core.users.email -- 0 rows.
//   (c) 2 hr.team_members rows currently have user_id IS NULL.
// Both (a) and (b) were clear, so this migration was written.
//
// active_status mapping: hr.active_status has exactly two values, 'active'
// and 'inactive' (read from the live pg_enum catalog). Only 'active' maps
// to core.users.is_active = true; 'inactive' (and nothing else exists)
// maps to false.
//
// Column names: hr.team_members already uses created_at/updated_at (the
// same names core.users uses), so no renaming was needed in the SELECT.
//
// These new rows must not appear anywhere the app lists or picks login
// users -- that's done by giving them can_login = false (Stage 1) and by
// the separate code change in this same task (see PROGRESS_LOG.md v20
// §3) that adds `can_login = true` to every such list/pick query. This
// migration itself only inserts the rows.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CoreUsersMergeStage2NoLoginRows1788515000000 implements MigrationInterface {
  name = 'CoreUsersMergeStage2NoLoginRows1788515000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO core.users (id, external_subject, name, email, phone, avatar_url, is_active, can_login, created_at, updated_at)
      SELECT
        tm.id,
        NULL,
        tm.name,
        tm.email,
        tm.phone,
        tm.avatar,
        (tm.status = 'active'::hr.active_status),
        false,
        tm.created_at,
        tm.updated_at
      FROM hr.team_members tm
      WHERE tm.user_id IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Fails if anything already references one of these rows by then (a
    // FK pointing at core.users, or a later stage's own re-key) -- that
    // failure is correct, not a bug: it means this stage is no longer
    // safely revertible alone and whatever stage created the reference
    // must be reverted first.
    await queryRunner.query(`
      DELETE FROM core.users
      WHERE can_login = false
        AND id IN (SELECT id FROM hr.team_members WHERE user_id IS NULL);
    `);
  }
}
