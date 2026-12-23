import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { ParseUuidLikePipe } from './parse-uuid-like.pipe';

const pipe = new ParseUuidLikePipe();

test('a well-formed uuid passes through unchanged, including hand-assigned non-RFC ids', () => {
  assert.equal(pipe.transform('10000000-0000-0000-0000-000000000001'), '10000000-0000-0000-0000-000000000001');
  assert.equal(pipe.transform('0e15431d-50ed-4a64-8e90-45a639c6782b'), '0e15431d-50ed-4a64-8e90-45a639c6782b');
});

test('static-looking segments are rejected with a 400 instead of reaching the database', () => {
  for (const bad of ['windows', 'vessels', 'today', '', '123', '0e15431d-50ed-4a64-8e90-45a639c6782']) {
    assert.throws(() => pipe.transform(bad), (err: unknown) => err instanceof BadRequestException);
  }
});
