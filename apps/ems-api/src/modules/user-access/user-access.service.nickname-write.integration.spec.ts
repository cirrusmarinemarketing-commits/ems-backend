import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DataSource } from 'typeorm';
import { UserAccessService } from './user-access.service';
import { User } from './entities/user.entity';
import { UserAccount } from './entities/user-account.entity';
import { UserProfile } from './entities/user-profile.entity';
import { StorageService } from '../storage/storage.service';
import { CreateUserDto } from './dto/create-user.dto';

// [Add Nickname to Existing User Profile Create/Update Workflow,
// claude_prompt.txt] Real DB, real UserAccessService.createUser()/
// updateUser()/findUserDetails() -- not mocks -- against a scratch database
// (restored from schema_dump_59(with_data).sql, never cirrus_db, checked
// below) exercising the real transaction and the real UserProfile entity's
// `nickname` column (added in an earlier round of this same task family).
// Covers every scenario this round's own Section 6 lists.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

let dataSource: DataSource;
let service: UserAccessService;

// Real fixture ids from the scratch database (a system role, a company,
// and an existing user to act as the creating/assigning actor).
const SYSTEM_ROLE_ID = '0b0382ce-b1bf-46b5-b223-44f127cc8903'; // Admin
const COMPANY_ID = '053fedf9-3d0d-49aa-b1aa-f7940edf16ca';
const ACTOR_ID = '0a014319-191c-47cf-97a5-a1a173c201b7';

let counter = 0;
function freshUsername(): string {
  counter += 1;
  return `nickname_write_test_${Date.now()}_${counter}`;
}

function makeCreateDto(overrides: Partial<CreateUserDto> = {}): CreateUserDto {
  return {
    companyId: COMPANY_ID,
    name: 'Test Person',
    username: freshUsername(),
    password: 'password123',
    roleIds: [SYSTEM_ROLE_ID],
    ...overrides,
  };
}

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

  service = new UserAccessService(
    dataSource.getRepository(User),
    dataSource,
    {} as StorageService, // not exercised by any method under test
  );
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

test('1. creating a user with a nickname persists the correct value', { skip: SKIP }, async () => {
  const created = await service.createUser(makeCreateDto({ nickname: 'Pom' }), ACTOR_ID);
  const details = await service.findUserDetails(created.id) as { nickname: string | null };
  assert.equal(details.nickname, 'Pom');
});

test('2. creating a user without a nickname preserves existing behavior (NULL, no error)', { skip: SKIP }, async () => {
  const created = await service.createUser(makeCreateDto(), ACTOR_ID);
  const details = await service.findUserDetails(created.id) as { nickname: string | null; firstName: string | null };
  assert.equal(details.nickname, null);
  // Existing behavior (name splitting into the profile) is unaffected.
  assert.equal(details.firstName, 'Test');
});

test('3. updating only the nickname changes the value without modifying other profile fields', { skip: SKIP }, async () => {
  const created = await service.createUser(
    makeCreateDto({ nickname: 'Original', email: 'nickname-test@example.com', phone: '0800000000', address: '123 Road', city: 'Phuket', country: 'TH' }),
    ACTOR_ID,
  );

  await service.updateUser(created.id, { nickname: 'Updated' });

  const details = await service.findUserDetails(created.id) as {
    nickname: string | null; email: string | null; phone: string | null; address: string | null; city: string | null; country: string | null;
  };
  assert.equal(details.nickname, 'Updated');
  assert.equal(details.email, 'nickname-test@example.com');
  assert.equal(details.phone, '0800000000');
  assert.equal(details.address, '123 Road');
  assert.equal(details.city, 'Phuket');
  assert.equal(details.country, 'TH');
});

test('4. omitting nickname from an update leaves the existing value unchanged', { skip: SKIP }, async () => {
  const created = await service.createUser(makeCreateDto({ nickname: 'StaysPut' }), ACTOR_ID);

  await service.updateUser(created.id, { phone: '0899999999' });

  const details = await service.findUserDetails(created.id) as { nickname: string | null; phone: string | null };
  assert.equal(details.nickname, 'StaysPut');
  assert.equal(details.phone, '0899999999');
});

test('5. sending null clears the nickname', { skip: SKIP }, async () => {
  const created = await service.createUser(makeCreateDto({ nickname: 'ToBeCleared' }), ACTOR_ID);

  await service.updateUser(created.id, { nickname: null });

  const details = await service.findUserDetails(created.id) as { nickname: string | null };
  assert.equal(details.nickname, null);
});

test('5b. sending an empty string also normalizes to null (same convention as email)', { skip: SKIP }, async () => {
  const created = await service.createUser(makeCreateDto({ nickname: 'ToBeCleared' }), ACTOR_ID);

  await service.updateUser(created.id, { nickname: '' });

  const details = await service.findUserDetails(created.id) as { nickname: string | null };
  assert.equal(details.nickname, null);
});

test('6. a nickname exceeding 100 characters is rejected by validation', async () => {
  const { validate } = await import('class-validator');
  const { plainToInstance } = await import('class-transformer');
  const dto = plainToInstance(CreateUserDto, makeCreateDto({ nickname: 'x'.repeat(101) }));
  const errors = await validate(dto);
  const nicknameError = errors.find((e) => e.property === 'nickname');
  assert.ok(nicknameError, 'expected a validation error on nickname');
  assert.ok(nicknameError!.constraints && 'maxLength' in nicknameError!.constraints);
});

test('6b. a nickname of exactly 100 characters is accepted by validation', async () => {
  const { validate } = await import('class-validator');
  const { plainToInstance } = await import('class-transformer');
  const dto = plainToInstance(CreateUserDto, makeCreateDto({ nickname: 'x'.repeat(100) }));
  const errors = await validate(dto);
  assert.equal(errors.find((e) => e.property === 'nickname'), undefined);
});

test('7. existing user creation and update behavior remains unchanged when nickname is not involved at all', { skip: SKIP }, async () => {
  const created = await service.createUser(
    makeCreateDto({ email: 'unaffected@example.com', phone: '0811111111' }),
    ACTOR_ID,
  );
  assert.equal(created.companyId, COMPANY_ID);

  const updated = await service.updateUser(created.id, { phone: '0822222222' });
  assert.ok(updated);

  const details = await service.findUserDetails(created.id) as { phone: string | null; email: string | null; nickname: string | null };
  assert.equal(details.phone, '0822222222');
  assert.equal(details.email, 'unaffected@example.com');
  assert.equal(details.nickname, null);
});

test('8. the saved nickname is returned by the existing profile/user-detail retrieval API after both create and update', { skip: SKIP }, async () => {
  const created = await service.createUser(makeCreateDto({ nickname: 'FromCreate' }), ACTOR_ID);
  let details = await service.findUserDetails(created.id) as { nickname: string | null };
  assert.equal(details.nickname, 'FromCreate');

  await service.updateUser(created.id, { nickname: 'FromUpdate' });
  details = await service.findUserDetails(created.id) as { nickname: string | null };
  assert.equal(details.nickname, 'FromUpdate');
});

test('createUser response itself does not include nickname (it never included any profile field)', { skip: SKIP }, async () => {
  const created = await service.createUser(makeCreateDto({ nickname: 'ShouldNotAppearHere' }), ACTOR_ID);
  assert.equal('nickname' in created, false);
  assert.equal('firstName' in created, false);
});
