"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TeamMemberEmailUnique1788488000000 = void 0;
class TeamMemberEmailUnique1788488000000 {
    constructor() {
        this.name = 'TeamMemberEmailUnique1788488000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`CREATE UNIQUE INDEX idx_team_members_email_unique ON hr.team_members (email) WHERE email IS NOT NULL;`);
    }
    async down(queryRunner) {
        await queryRunner.query(`DROP INDEX IF EXISTS hr.idx_team_members_email_unique;`);
    }
}
exports.TeamMemberEmailUnique1788488000000 = TeamMemberEmailUnique1788488000000;
