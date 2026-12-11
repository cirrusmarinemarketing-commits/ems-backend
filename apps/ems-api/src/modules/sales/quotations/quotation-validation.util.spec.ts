import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PART_OR_LABOUR_REQUIRED_ERROR } from './quotation-validation.util';

// claude_prompt.txt ("Standardize user-visible spelling to US English:
// 'Labour' -> 'Labor'"): a focused regression test pinning this message's
// text to the US spelling. The exported constant's own name,
// PART_OR_LABOUR_REQUIRED_ERROR, is unchanged -- only the string value it
// holds (the text actually sent to the frontend as this quotation's
// validation error) changed. quotations.service.spec.ts's own existing
// end-to-end test for this error was updated to the same new spelling.
test('PART_OR_LABOUR_REQUIRED_ERROR uses the US spelling "Labor", not "Labour"', () => {
  assert.equal(PART_OR_LABOUR_REQUIRED_ERROR, 'At least one Part or Labor is required');
});
