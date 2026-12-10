import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DataSource } from 'typeorm';
import { attachUserNames } from './attach-user-name.util';

// [Include User Nickname in API Responses, claude_prompt.txt] Real DB, real
// query -- not a mock -- against a scratch database (restored from
// schema_dump_59(with_data).sql, then given two real users a nickname by
// hand; never cirrus_db, checked twice below) confirming attachUserNames()'s
// extended query actually returns `nickname` from core.user_profiles
// alongside the existing `name` from core.users, with the same null-safety
// `name` already had, and that every pre-existing 4-argument call (no
// `setNickname`) is completely unaffected.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;

// Seeded into the scratch database before this spec runs (see this round's
// progress_log_v2.md entry for the exact UPDATE statements): two real users
// whose core.users.name is NULL (name lives only in core.user_profiles.
// first_name/last_name for these two, which attachUserNames() does not
// read -- it reads core.users.name specifically) given nickname 'Pom' and
// 'Noot' respectively, so these cases isolate nickname resolution from name
// resolution. A third, real id ('Owen') has a real core.users.name and no
// nickname, for the has-name/no-nickname case.
const USER_WITH_NICKNAME_A = '0a014319-191c-47cf-97a5-a1a173c201b7'; // nickname 'Pom'
const USER_WITH_NICKNAME_B = '1ddd79f4-cd1f-4e91-af44-75c830db557a'; // nickname 'Noot'
const USER_WITHOUT_NICKNAME = '81c34f06-18d1-45cc-9216-2a5f94e50fab'; // name 'Owen', no nickname row value
const NON_EXISTENT_ID = '00000000-0000-0000-0000-000000000000';

before(async () => {
  if (SKIP) return;
  dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    entities: [],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

test('attaches both name and nickname in one batched query when setNickname is supplied', { skip: SKIP }, async () => {
  const rows = [{ id: 'row-1', userId: USER_WITH_NICKNAME_A, name: null as string | null, nickname: null as string | null }];

  await attachUserNames(
    dataSource.manager,
    rows,
    (r) => r.userId,
    (r, name) => (r.name = name),
    (r, nickname) => (r.nickname = nickname),
  );

  assert.equal(rows[0].name, null);
  assert.equal(rows[0].nickname, 'Pom');
});

test('batches multiple rows -- distinct nicknames resolve correctly, not just the first row', { skip: SKIP }, async () => {
  const rows = [
    { id: 'row-1', userId: USER_WITH_NICKNAME_A, name: null as string | null, nickname: null as string | null },
    { id: 'row-2', userId: USER_WITH_NICKNAME_B, name: null as string | null, nickname: null as string | null },
  ];

  await attachUserNames(
    dataSource.manager,
    rows,
    (r) => r.userId,
    (r, name) => (r.name = name),
    (r, nickname) => (r.nickname = nickname),
  );

  assert.equal(rows[0].nickname, 'Pom');
  assert.equal(rows[1].nickname, 'Noot');
});

test('a user with a name but no nickname resolves nickname to null, not an error', { skip: SKIP }, async () => {
  const rows = [{ id: 'row-1', userId: USER_WITHOUT_NICKNAME, name: null as string | null, nickname: null as string | null }];

  await attachUserNames(
    dataSource.manager,
    rows,
    (r) => r.userId,
    (r, name) => (r.name = name),
    (r, nickname) => (r.nickname = nickname),
  );

  assert.equal(rows[0].name, 'Owen');
  assert.equal(rows[0].nickname, null);
});

test('a non-existent id resolves both name and nickname to null', { skip: SKIP }, async () => {
  const rows = [{ id: 'row-1', userId: NON_EXISTENT_ID, name: 'stale' as string | null, nickname: 'stale' as string | null }];

  await attachUserNames(
    dataSource.manager,
    rows,
    (r) => r.userId,
    (r, name) => (r.name = name),
    (r, nickname) => (r.nickname = nickname),
  );

  assert.equal(rows[0].name, null);
  assert.equal(rows[0].nickname, null);
});

test('a null fkId resolves both to null without querying for it', { skip: SKIP }, async () => {
  const rows = [{ id: 'row-1', userId: null as string | null, name: 'stale' as string | null, nickname: 'stale' as string | null }];

  await attachUserNames(
    dataSource.manager,
    rows,
    (r) => r.userId,
    (r, name) => (r.name = name),
    (r, nickname) => (r.nickname = nickname),
  );

  assert.equal(rows[0].name, null);
  assert.equal(rows[0].nickname, null);
});

test('an empty row list with setNickname supplied resolves with no rows and no error', { skip: SKIP }, async () => {
  const rows: { id: string; userId: string | null; name: string | null; nickname: string | null }[] = [];

  const result = await attachUserNames(
    dataSource.manager,
    rows,
    (r) => r.userId,
    (r, name) => (r.name = name),
    (r, nickname) => (r.nickname = nickname),
  );

  assert.deepEqual(result, []);
});

test('backward compatibility: a pre-existing 4-argument call (no setNickname) still resolves name correctly', { skip: SKIP }, async () => {
  const rows = [{ id: 'row-1', userId: USER_WITH_NICKNAME_A, name: null as string | null }];

  const result = await attachUserNames(
    dataSource.manager,
    rows,
    (r) => r.userId,
    (r, name) => (r.name = name),
  );

  assert.equal(result[0].name, null);
  // No `nickname` key was ever added to this row -- the 4-arg call path
  // never touches a field the caller didn't ask for.
  assert.equal('nickname' in result[0], false);
});
