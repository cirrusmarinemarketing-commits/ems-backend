import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { ReminderController } from './reminders.controller';
import type { ReminderService } from './reminders.service';
import type { User } from '../../user-access/entities/user.entity';

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 4] A reminder is a personal to-do created by and for its own
// creator. Before this round, findAll()/findOne() had no ownership check
// at all -- unconditionally self-scoped, same rationale as notifications.
function makeUser(id: string): User { return { id } as User; }

function makeController() {
  const rows = [
    { id: 'rem-1', createdBy: 'user-1', title: 'mine' },
    { id: 'rem-2', createdBy: 'user-2', title: 'theirs' },
  ];
  const calls: { method: string; id?: string }[] = [];
  const service = {
    findAllForCreator: async (createdBy: string) => { calls.push({ method: 'findAllForCreator', id: createdBy }); return rows.filter((r) => r.createdBy === createdBy); },
    findOne: async (id: string) => rows.find((r) => r.id === id) ?? null,
  } as unknown as ReminderService;
  const Controller = ReminderController as any;
  return { controller: new Controller(service), calls };
}

test('any caller listing reminders gets only their OWN, regardless of role', async () => {
  const { controller, calls } = makeController();
  const result = await controller.findAll(makeUser('user-1')) as { id: string }[];
  assert.deepEqual(result.map((r) => r.id), ['rem-1']);
  assert.deepEqual(calls, [{ method: 'findAllForCreator', id: 'user-1' }]);
});

test('any caller attempting to read ANOTHER employee\'s reminder by id is rejected', async () => {
  const { controller } = makeController();
  await assert.rejects(() => controller.findOne('rem-2', makeUser('user-1')), ForbiddenException);
});

test('a caller reading their OWN reminder by id succeeds', async () => {
  const { controller } = makeController();
  const result = await controller.findOne('rem-1', makeUser('user-1'));
  assert.equal((result as { id: string }).id, 'rem-1');
});
