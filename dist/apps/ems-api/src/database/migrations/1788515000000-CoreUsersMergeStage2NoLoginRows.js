"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CoreUsersMergeStage2NoLoginRows1788515000000 = void 0;
class CoreUsersMergeStage2NoLoginRows1788515000000 {
    constructor() {
        this.name = 'CoreUsersMergeStage2NoLoginRows1788515000000';
    }
    async up(queryRunner) {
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
    async down(queryRunner) {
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
exports.CoreUsersMergeStage2NoLoginRows1788515000000 = CoreUsersMergeStage2NoLoginRows1788515000000;
