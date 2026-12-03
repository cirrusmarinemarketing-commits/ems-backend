import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { NotificationController } from './notifications.controller';
import type { NotificationService } from './notifications.service';
import type { User } from '../../user-access/entities/user.entity';

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 4] A notification's userId is its recipient. Before this round,
// findAll()/findOne() had no ownership check at all -- any overview.read
// holder could read every employee's private notification inbox. There is
// no legitimate business case for cross-employee access here, so the fix
// is unconditional (no elevated-role bypass, unlike other findings).
function makeUser(id: string): User { return { id } as User; }

function makeController() {
  const rows = [
    { id: 'notif-1', userId: 'user-1', message: 'mine' },
    { id: 'notif-2', userId: 'user-2', message: 'theirs' },
  ];
  const calls: { method: string; id?: string }[] = [];
  const service = {
    findAllForRecipient: async (userId: string) => { calls.push({ method: 'findAllForRecipient', id: userId }); return rows.filter((r) => r.userId === userId); },
    findOne: async (id: string) => rows.find((r) => r.id === id) ?? null,
  } as unknown as NotificationService;
  const Controller = NotificationController as any;
  return { controller: new Controller(service), calls };
}

test('any caller listing notifications gets only their OWN, regardless of role', async () => {
  const { controller, calls } = makeController();
  const result = await controller.findAll(makeUser('user-1')) as { id: string }[];
  assert.deepEqual(result.map((r) => r.id), ['notif-1']);
  assert.deepEqual(calls, [{ method: 'findAllForRecipient', id: 'user-1' }]);
});

test('any caller attempting to read ANOTHER employee\'s notification by id is rejected', async () => {
  const { controller } = makeController();
  await assert.rejects(() => controller.findOne('notif-2', makeUser('user-1')), ForbiddenException);
});

test('a caller reading their OWN notification by id succeeds', async () => {
  const { controller } = makeController();
  const result = await controller.findOne('notif-1', makeUser('user-1'));
  assert.equal((result as { id: string }).id, 'notif-1');
});
