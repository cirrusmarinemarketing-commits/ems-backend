import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DataSource } from 'typeorm';
import { TeamMemberService } from './team-members.service';
import { TeamMember } from './entities/team-member.entity';

// [Include User Nickname in API Responses, claude_prompt.txt] Real DB, real
// TeamMemberService.findOne() (which calls the real composeTeamMembers())
// against the same scratch database as the other nickname integration
// specs this round (never cirrus_db, checked below). Confirms the
// composeTeamMembers() raw-SQL change actually reaches TeamMember.nickname
// and survives toJSON() -- not just that the entity declares the field.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let service: TeamMemberService;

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
    entities: [TeamMember],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }

  service = new TeamMemberService(
    dataSource.getRepository(TeamMember),
    dataSource,
    // Not exercised by findOne().
    {} as ConstructorParameters<typeof TeamMemberService>[2],
  );
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

test('findOne composes the real nickname onto the TeamMember row', { skip: SKIP }, async () => {
  const member = await service.findOne(USER_WITH_NICKNAME);
  assert.ok(member);
  assert.equal(member!.nickname, 'Pom');
  // Also survives this entity's own toJSON() override -- the actual shape
  // a real API response would serialize.
  assert.equal((member as unknown as { toJSON: () => { nickname: string | null } }).toJSON().nickname, 'Pom');
});

test('findOne resolves null nickname (not an error) for a user whose profile has none', { skip: SKIP }, async () => {
  const member = await service.findOne(USER_WITHOUT_NICKNAME);
  assert.ok(member);
  assert.equal(member!.nickname, null);
});
