import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidBangkokDateKey, daysBetweenBangkokDateKeys } from './bangkok-time.util';

// claude_prompt.txt ("Implement Office Daily Report enhancements"): unit
// tests for the two date-arithmetic helpers this task added, since both
// are now the sole basis for Office Report backdating's date-boundary
// rules (reject future, reject >7 days back, reject an invalid calendar
// date).

test('isValidBangkokDateKey: a well-formed, real calendar date is valid', () => {
  assert.equal(isValidBangkokDateKey('2026-12-16'), true);
  assert.equal(isValidBangkokDateKey('2026-01-01'), true);
  assert.equal(isValidBangkokDateKey('2024-02-29'), true); // real leap day
});

test('isValidBangkokDateKey: wrong shape is rejected', () => {
  assert.equal(isValidBangkokDateKey('2026-12-16T00:00:00Z'), false, 'a full datetime is not a plain date key');
  assert.equal(isValidBangkokDateKey('12-16-2026'), false, 'wrong field order');
  assert.equal(isValidBangkokDateKey('2026-1-6'), false, 'missing zero-padding');
  assert.equal(isValidBangkokDateKey(''), false);
  assert.equal(isValidBangkokDateKey('not-a-date'), false);
});

test('isValidBangkokDateKey: a shape-valid but calendar-invalid date is rejected (does not silently roll over)', () => {
  assert.equal(isValidBangkokDateKey('2026-02-30'), false, 'February never has 30 days');
  assert.equal(isValidBangkokDateKey('2023-02-29'), false, '2023 is not a leap year');
  assert.equal(isValidBangkokDateKey('2026-13-01'), false, 'month 13 does not exist');
  assert.equal(isValidBangkokDateKey('2026-00-01'), false, 'month 0 does not exist');
});

test('daysBetweenBangkokDateKeys: same date is zero', () => {
  assert.equal(daysBetweenBangkokDateKeys('2026-12-16', '2026-12-16'), 0);
});

test('daysBetweenBangkokDateKeys: positive when toKey is later', () => {
  assert.equal(daysBetweenBangkokDateKeys('2026-12-16', '2026-12-17'), 1);
  assert.equal(daysBetweenBangkokDateKeys('2026-12-16', '2026-12-23'), 7);
});

test('daysBetweenBangkokDateKeys: negative when toKey is earlier', () => {
  assert.equal(daysBetweenBangkokDateKeys('2026-12-16', '2026-12-15'), -1);
  assert.equal(daysBetweenBangkokDateKeys('2026-12-16', '2026-12-09'), -7);
  assert.equal(daysBetweenBangkokDateKeys('2026-12-16', '2026-12-08'), -8);
});

test('daysBetweenBangkokDateKeys: correctly crosses a month/year boundary', () => {
  assert.equal(daysBetweenBangkokDateKeys('2026-01-01', '2025-12-25'), -7);
  assert.equal(daysBetweenBangkokDateKeys('2026-12-28', '2027-01-02'), 5);
});
