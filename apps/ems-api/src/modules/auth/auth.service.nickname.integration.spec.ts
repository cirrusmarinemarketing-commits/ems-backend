import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DataSource } from 'typeorm';
import { AuthService } from './auth.service';
import { User } from '../user-access/entities/user.entity';
import { UserAccount } from '../user-access/entities/user-account.entity';
import { UserProfile } from '../user-access/entities/user-profile.entity';

// [Include User Nickname in API Responses, claude_prompt.txt] Real DB, real
// TypeORM repositories, real AuthService.getUserById() (which calls the
// same private buildUserResponse() that login()/me()/ssoFromCookie()/
// exchangeQtHandoffToken() all share) -- not mocks -- against the same
// scratch database as attach-user-name.util.integration.spec.ts (never
// cirrus_db, checked below). Confirms the end-to-end wiring: UserProfile
// entity's new `nickname` column actually reaches AuthenticatedUser.nickname
// through a real repository fetch, for both a user who has one and a user
// who does not.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let authService: AuthService;

const USER_WITH_NICKNAME = '0a014319-191c-47cf-97a5-a1a173c201b7'; // profile.nickname = 'Pom'
const USER_WITHOUT_NICKNAME = '81c34f06-18d1-45cc-9216-2a5f94e50fab'; // profile.nickname IS NULL

before(async () => {
  if (SKIP) return;
  dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    entities: [User, UserAccount, UserProfile],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }

  authService = new AuthService(
    dataSource.getRepository(User),
    dataSource.getRepository(UserAccount),
    dataSource.getRepository(UserProfile),
    dataSource,
    // Not exercised by getUserById().
    {} as ConstructorParameters<typeof AuthService>[4],
    {} as ConstructorParameters<typeof AuthService>[5],
  );
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

test('getUserById returns the real nickname for a user whose profile has one', { skip: SKIP }, async () => {
  const user = await authService.getUserById(USER_WITH_NICKNAME);
  assert.equal(user.nickname, 'Pom');
});

test('getUserById returns null nickname (not an error) for a user whose profile has none', { skip: SKIP }, async () => {
  const user = await authService.getUserById(USER_WITHOUT_NICKNAME);
  assert.equal(user.nickname, null);
  // Existing fields are still present and unaffected -- buildUserResponse's
  // `name` comes from profile.firstName/lastName (not core.users.name,
  // which attachUserNames() reads instead -- a different mechanism, see
  // this round's own report for why).
  assert.equal(user.firstName, 'Jirawat');
});
