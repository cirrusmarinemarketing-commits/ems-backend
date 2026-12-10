import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DataSource } from 'typeorm';
import { UserAccessService } from './user-access.service';
import { User } from './entities/user.entity';

// [Include User Nickname in API Responses, claude_prompt.txt] Real DB, real
// UserAccessService -- not mocks -- against the same scratch database as
// this round's other nickname integration specs (never cirrus_db, checked
// below). Covers specifically findAllUserRoleAssignments(), whose raw SQL
// has a GROUP BY: adding `p.nickname` to its SELECT list without also
// adding it to GROUP BY would be a Postgres error ("column must appear in
// GROUP BY or be used in an aggregate function") that only surfaces at
// query execution, never at `tsc` or review time -- this test actually
// executes that query. Also covers findUserDetails(), the one endpoint
// this task's own Phase 3 names ("Verify user-related responses across the
// affected modules" -- User Management's detail view).
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let service: UserAccessService;

const USER_WITH_NICKNAME = '0a014319-191c-47cf-97a5-a1a173c201b7'; // profile.nickname = 'Pom'

before(async () => {
  if (SKIP) return;
  dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    entities: [User],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }

  service = new UserAccessService(
    dataSource.getRepository(User),
    dataSource,
    // Not exercised by either method under test.
    {} as ConstructorParameters<typeof UserAccessService>[2],
  );
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

test('findAllUserRoleAssignments executes successfully with nickname in the GROUP BY and returns the real value', { skip: SKIP }, async () => {
  const rows: { user_id: string; nickname: string | null }[] = await service.findAllUserRoleAssignments();
  const row = rows.find((r) => r.user_id === USER_WITH_NICKNAME);
  assert.ok(row, 'expected the seeded user to appear in the role-assignment list');
  assert.equal(row!.nickname, 'Pom');
});

test('findUserDetails includes nickname alongside firstName/lastName', { skip: SKIP }, async () => {
  const details = await service.findUserDetails(USER_WITH_NICKNAME) as { nickname: string | null; firstName: string | null };
  assert.equal(details.nickname, 'Pom');
  assert.equal(details.firstName, 'Phoompak');
});
