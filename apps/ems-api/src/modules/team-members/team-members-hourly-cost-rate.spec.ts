import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TeamMemberService } from './team-members.service';
import { TeamMember } from './entities/team-member.entity';

// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirement 2: dedicated, self-contained spec for
// hourlyCostRate/GET-/team-members, deliberately NOT added to the existing
// team-members.service.spec.ts. That file's own shared `makeFakeDataSource`
// helper has no branch at all for composeTeamMembers()'s own
// core.users/departments/user_accounts/user_profiles/employees join query
// -- every unmatched SQL string falls through to its catch-all `return []`,
// which is the root cause of several of that file's existing, unrelated
// failing tests (confirmed by reading the fake directly before writing
// this -- out of this task's scope to fix). Extending that shared fake
// would risk entangling this task's own new coverage with that pre-existing
// breakage; a small, isolated fake scoped to exactly this one query is
// safer and keeps this file's tests meaningful on their own.

type FakeDetailsRow = {
  id: string;
  department?: string | null;
  username?: string | null;
  is_active?: boolean | null;
  access_scope?: string | null;
  external_subject?: string | null;
  email?: string | null;
  nickname?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  employee_code?: string | null;
  start_date?: string | null;
  employment_type?: string | null;
  hourly_cost_rate?: string | null;
};

function makeFakeDataSource(detailsById: Map<string, FakeDetailsRow>) {
  const manager = {
    query: async (sql: string, params: unknown[] = []) => {
      if (sql.includes('LEFT JOIN core.employees e')) {
        const [ids] = params as [string[]];
        return ids.map((id) => detailsById.get(id)).filter((row): row is FakeDetailsRow => !!row);
      }
      if (sql.includes('core.user_roles ur') && sql.includes('core.roles r')) {
        return []; // attachIsTechnician -- nobody holds Technician in these fixtures.
      }
      return [];
    },
  };
  return { manager, query: manager.query, transaction: async (cb: (m: typeof manager) => Promise<unknown>) => cb(manager) };
}

function makeRow(id: string, overrides: Partial<TeamMember> = {}): TeamMember {
  return Object.assign(new TeamMember(), {
    id,
    name: 'Test Person',
    profile: null,
    departmentId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });
}

function makeFakeRepo(rows: TeamMember[]) {
  return {
    find: async () => rows,
    findOne: async ({ where }: { where: { id: string } }) => rows.find((r) => r.id === where.id) ?? null,
  };
}

function makeService(repo: ReturnType<typeof makeFakeRepo>, dataSource: ReturnType<typeof makeFakeDataSource>) {
  return new TeamMemberService(repo as unknown as never, dataSource as unknown as never, {} as unknown as never);
}

// --- Requirement 2 test list -------------------------------------------

test('GET /team-members (findOne): returns the correct, real hourly cost rate for a configured employee', async () => {
  const repo = makeFakeRepo([makeRow('u1')]);
  const dataSource = makeFakeDataSource(new Map([['u1', { id: 'u1', hourly_cost_rate: '450.00' }]]));
  const service = makeService(repo, dataSource);

  const found = await service.findOne('u1');
  assert.equal(found?.hourlyCostRate, 450);
});

test('GET /team-members (findAll): employees with DIFFERENT rates each receive their own, not a shared/leaked value', async () => {
  const repo = makeFakeRepo([makeRow('u1'), makeRow('u2')]);
  const dataSource = makeFakeDataSource(
    new Map([
      ['u1', { id: 'u1', hourly_cost_rate: '300.00' }],
      ['u2', { id: 'u2', hourly_cost_rate: '500.00' }],
    ]),
  );
  const service = makeService(repo, dataSource);

  const all = await service.findAll();
  const byId = new Map(all.map((r) => [r.id, r.hourlyCostRate]));
  assert.equal(byId.get('u1'), 300);
  assert.equal(byId.get('u2'), 500);
});

test('GET /team-members: an employee with NO configured rate returns null, not 0 or a default value', async () => {
  const repo = makeFakeRepo([makeRow('u1')]);
  const dataSource = makeFakeDataSource(new Map([['u1', { id: 'u1', hourly_cost_rate: null }]]));
  const service = makeService(repo, dataSource);

  const found = await service.findOne('u1');
  assert.equal(found?.hourlyCostRate, null);
});

test('GET /team-members: a person with no core.employees row at all (join produces no row) also returns null, not undefined', async () => {
  const repo = makeFakeRepo([makeRow('u1')]);
  const dataSource = makeFakeDataSource(new Map()); // no details row for u1 at all
  const service = makeService(repo, dataSource);

  const found = await service.findOne('u1');
  assert.equal(found?.hourlyCostRate, null);
});
