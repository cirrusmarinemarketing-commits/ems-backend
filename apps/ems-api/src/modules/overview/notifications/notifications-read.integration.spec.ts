import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { NotificationController } from './notifications.controller';
import { NotificationService } from './notifications.service';
import { Notification } from './entities/notification.entity';

// claude_prompt.txt ("v234 -- Implement Notification Read API"): real
// NotificationController/NotificationService classes, not mocks, against
// a disposable scratch database -- same pattern this session's other
// ownership-authorization specs (e.g.
// requisitions-patch-authorization.audit.spec.ts) already use, so the
// actual TypeORM `update({ id, userId }, ...)`/`update({ userId,
// isRead: false }, ...)` calls run against a real Postgres instance, not
// a stubbed repository.
const SKIP = !process.env.DB_DATABASE || process.env.DB_DATABASE === 'cirrus_db';

const FK = {
  companyId: '053fedf9-3d0d-49aa-b1aa-f7940edf16ca',
};

let dataSource: DataSource;
let service: NotificationService;
let controller: NotificationController;

async function createUser(): Promise<string> {
  const id = randomUUID();
  await dataSource.query(`INSERT INTO core.users (id, name, company_id) VALUES ($1, 'Notif Read Test User', $2)`, [id, FK.companyId]);
  return id;
}

async function createNotification(userId: string, isRead = false): Promise<string> {
  const id = randomUUID();
  await dataSource.query(
    `INSERT INTO core.notifications (id, user_id, title, message, is_read, created_by) VALUES ($1, $2, 'Test notification', 'Test message', $3, $2)`,
    [id, userId, isRead],
  );
  return id;
}

async function rawIsRead(id: string): Promise<boolean> {
  const [row] = await dataSource.query(`SELECT is_read FROM core.notifications WHERE id = $1`, [id]);
  return row.is_read;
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
    entities: [Notification],
    synchronize: false,
  });
  await dataSource.initialize();
  const [{ current_database }] = await dataSource.query('SELECT current_database()');
  if (current_database === 'cirrus_db') {
    throw new Error('Refusing to run: connected database is cirrus_db.');
  }
  service = new NotificationService(dataSource.getRepository(Notification));
  controller = new NotificationController(service);
});

after(async () => {
  if (dataSource?.isInitialized) await dataSource.destroy();
});

// --- PATCH :id/read ---------------------------------------------------

test('owner can mark their own notification as read', { skip: SKIP }, async () => {
  const ownerId = await createUser();
  const notifId = await createNotification(ownerId, false);

  const result = await controller.markAsRead(notifId, { id: ownerId } as never);
  assert.equal(result.isRead, true);
  assert.equal(await rawIsRead(notifId), true);
});

test('a non-owner is rejected with ForbiddenException and the notification remains unchanged', { skip: SKIP }, async () => {
  const ownerId = await createUser();
  const otherId = await createUser();
  const notifId = await createNotification(ownerId, false);

  await assert.rejects(
    () => controller.markAsRead(notifId, { id: otherId } as never),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      return true;
    },
  );
  assert.equal(await rawIsRead(notifId), false, 'a rejected non-owner attempt must not have mutated the notification');
});

test('a nonexistent notification id returns NotFoundException', { skip: SKIP }, async () => {
  const someUserId = await createUser();
  await assert.rejects(
    () => controller.markAsRead(randomUUID(), { id: someUserId } as never),
    (err: unknown) => {
      assert.ok(err instanceof NotFoundException);
      return true;
    },
  );
});

test('an already-read notification remains read when the owner marks it read again (idempotent, no error)', { skip: SKIP }, async () => {
  const ownerId = await createUser();
  const notifId = await createNotification(ownerId, true);

  const result = await controller.markAsRead(notifId, { id: ownerId } as never);
  assert.equal(result.isRead, true);
  assert.equal(await rawIsRead(notifId), true);
});

// --- PATCH read-all -----------------------------------------------------

test('mark-all updates only the current user\'s unread notifications and reports how many changed', { skip: SKIP }, async () => {
  const userA = await createUser();
  const userB = await createUser();
  const a1 = await createNotification(userA, false);
  const a2 = await createNotification(userA, false);
  const aAlreadyRead = await createNotification(userA, true);
  const b1 = await createNotification(userB, false);

  const result = await controller.markAllAsRead({ id: userA } as never);
  assert.equal(result.updated, 2, 'only the two previously-unread notifications belonging to userA should be counted');

  assert.equal(await rawIsRead(a1), true);
  assert.equal(await rawIsRead(a2), true);
  assert.equal(await rawIsRead(aAlreadyRead), true, 'an already-read notification must remain read');
  assert.equal(await rawIsRead(b1), false, 'userB\'s unread notification must be completely untouched by userA\'s mark-all');
});

test('repeated mark-all requests are safe and idempotent', { skip: SKIP }, async () => {
  const userId = await createUser();
  await createNotification(userId, false);
  await createNotification(userId, false);

  const first = await controller.markAllAsRead({ id: userId } as never);
  assert.equal(first.updated, 2);

  const second = await controller.markAllAsRead({ id: userId } as never);
  assert.equal(second.updated, 0, 'a repeated call must find nothing left unread and report zero, not error');
});

// --- Existing GET ownership behavior remains intact ----------------------

test('existing GET behavior is unaffected: owner can still read their own notification by id', { skip: SKIP }, async () => {
  const ownerId = await createUser();
  const notifId = await createNotification(ownerId, false);
  const record = await controller.findOne(notifId, { id: ownerId } as never);
  assert.equal((record as Notification).id, notifId);
});

test('existing GET behavior is unaffected: a non-owner is still rejected from reading another user\'s notification by id', { skip: SKIP }, async () => {
  const ownerId = await createUser();
  const otherId = await createUser();
  const notifId = await createNotification(ownerId, false);
  await assert.rejects(
    () => controller.findOne(notifId, { id: otherId } as never),
    (err: unknown) => {
      assert.ok(err instanceof ForbiddenException);
      return true;
    },
  );
});

test('existing GET behavior is unaffected: findAll returns only the caller\'s own notifications', { skip: SKIP }, async () => {
  const userA = await createUser();
  const userB = await createUser();
  await createNotification(userA, false);
  await createNotification(userB, false);

  const result = (await controller.findAll({ id: userA } as never)) as Notification[];
  assert.ok(result.every((n) => n.userId === userA));
  assert.ok(result.length >= 1);
});
