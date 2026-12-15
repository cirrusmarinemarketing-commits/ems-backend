import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirement 2: "Add hourly_cost_rate to the appropriate existing
// employee or user data model... determine the correct ownership by
// inspecting core.users, hr.employees, their relationship, and existing
// team-member queries... avoid maintaining duplicate authoritative rates
// in both tables."
//
// Decision: core.employees, not core.users. Reasoning (see
// backend_ship_repair_implementation.md §6 for the full writeup):
// 1. core.users is pure identity (confirmed by reading user.entity.ts
//    directly: id, companyId, departmentId, name, profile, timestamps --
//    nothing employment-specific lives there any more).
// 2. core.employees is ALREADY this codebase's one established home for
//    employment-specific attributes that are not identity (employee_code,
//    start_date, employment_type, employment_status -- confirmed by
//    reading team-members.service.ts's own composeTeamMembers() join and
//    the table's own formalizing migration, 1788527000000-
//    FormalizeEmployeesAndDeviceScansSource.ts). A per-employee cost rate
//    is squarely the same kind of fact.
// 3. "hr.employees" (as the task's own generic wording names it) does not
//    exist in this codebase at all -- confirmed by a repo-wide grep
//    returning zero matches -- so there is no second table this could even
//    duplicate into; core.employees already is the one and only non-core.
//    users employee table.
// 4. core.employees has NO TypeORM entity anywhere in this codebase, by
//    deliberate, repeated convention (6+ existing call sites access it via
//    raw SQL only -- auth.service.ts, app-attendance.service.ts,
//    device-scans.service.ts, departments.service.ts, team-members.
//    service.ts, user-access.service.ts). This migration and every new
//    read/write of this column follow that same convention rather than
//    introducing the first-ever entity for this table.
//
// Nullable (requirement 9: "define consistent handling for employees whose
// rate has not been configured" -- NULL is that explicit, identifiable
// "not configured" state, never a silent 0 or a copied default).
// numeric(10,2) matches this codebase's other currency-shaped columns
// (e.g. procurement.suppliers.rating is numeric(2,1); hr.compensation.
// base_salary's own precision, confirmed via
// 1788548000000-CompensationBaseSalaryPrecision.ts, is numeric(12,2) --
// 10,2 is ample for an hourly rate specifically, never a monthly salary
// figure). CHECK (>= 0): a negative hourly cost rate is never meaningful.
export class EmployeeHourlyCostRate1796202000000 implements MigrationInterface {
  name = 'EmployeeHourlyCostRate1796202000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE core.employees
        ADD COLUMN hourly_cost_rate numeric(10, 2) NULL
          CONSTRAINT chk_employees_hourly_cost_rate_non_negative CHECK (hourly_cost_rate >= 0);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE core.employees DROP COLUMN IF EXISTS hourly_cost_rate;
    `);
  }
}
