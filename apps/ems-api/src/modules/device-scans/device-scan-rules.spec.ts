import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WindowDef,
  computeWorkDate,
  findWindow,
  computeLateMinutes,
  computeEarlyLeaveMinutes,
  recomputeGroupCounted,
  computeFlagForWorkDate,
} from './device-scan-rules';

// Seed windows from claude_prompt.txt §2.1, with an override hook for the
// "morning grace 5" cases.
function seedWindows(morningGrace = 0): WindowDef[] {
  return [
    { code: 'morning_in', kind: 'in', fromMinutes: 120, untilMinutes: 720, referenceMinutes: 480, graceMinutes: morningGrace },
    { code: 'lunch_out', kind: 'lunch', fromMinutes: 720, untilMinutes: 750, referenceMinutes: null, graceMinutes: 0 },
    { code: 'afternoon_in', kind: 'in', fromMinutes: 750, untilMinutes: 810, referenceMinutes: 780, graceMinutes: morningGrace },
    { code: 'leave', kind: 'out', fromMinutes: 990, untilMinutes: 1380, referenceMinutes: 1020, graceMinutes: 0 },
  ];
}

function bkk(dateKey: string, hhmm: string): Date {
  const normalized = hhmm.length === 5 ? `${hhmm}:00` : hhmm;
  return new Date(`${dateKey}T${normalized}+07:00`);
}

test('07:55 -> morning_in, counted, no late', () => {
  const w = findWindow(seedWindows(), bkk('2026-10-23', '07:55'));
  assert.equal(w?.code, 'morning_in');
  assert.equal(computeLateMinutes(w!, bkk('2026-10-23', '07:55')), null);
});

test('08:00:30 -> morning_in, not late (truncated to the minute)', () => {
  const scannedAt = new Date('2026-10-23T08:00:30+07:00');
  const w = findWindow(seedWindows(), scannedAt);
  assert.equal(w?.code, 'morning_in');
  assert.equal(computeLateMinutes(w!, scannedAt), null);
});

test('08:10 as the first scan -> late_minutes 10', () => {
  const w = findWindow(seedWindows(), bkk('2026-10-23', '08:10'));
  assert.equal(computeLateMinutes(w!, bkk('2026-10-23', '08:10')), 10);
});

test('morning grace 5: 08:05 not late, 08:06 late_minutes 6', () => {
  const w = findWindow(seedWindows(5), bkk('2026-10-23', '08:05'))!;
  assert.equal(computeLateMinutes(w, bkk('2026-10-23', '08:05')), null);
  assert.equal(computeLateMinutes(w, bkk('2026-10-23', '08:06')), 6);
});

test('a second scan 08:20 in morning_in -> not counted, duplicate_in_window', () => {
  const first = { id: 'a', scannedAt: bkk('2026-10-23', '07:55') };
  const second = { id: 'b', scannedAt: bkk('2026-10-23', '08:20') };
  const result = recomputeGroupCounted([first, second]);
  assert.deepEqual(result.find((r) => r.id === 'a'), { id: 'a', counted: true, reason: null });
  assert.deepEqual(result.find((r) => r.id === 'b'), { id: 'b', counted: false, reason: 'duplicate_in_window' });
});

test('12:10 -> lunch_out counted, no lateness for lunch kind', () => {
  const w = findWindow(seedWindows(), bkk('2026-10-23', '12:10'))!;
  assert.equal(w.code, 'lunch_out');
  assert.equal(computeLateMinutes(w, bkk('2026-10-23', '12:10')), null);
  assert.equal(computeEarlyLeaveMinutes(w, bkk('2026-10-23', '12:10')), null);
});

test('12:40 -> afternoon_in counted, not late', () => {
  const w = findWindow(seedWindows(), bkk('2026-10-23', '12:40'))!;
  assert.equal(w.code, 'afternoon_in');
  assert.equal(computeLateMinutes(w, bkk('2026-10-23', '12:40')), null);
});

test('first scan of the afternoon at 13:10 -> late_minutes 10 (13:40 is a duplicate)', () => {
  const w = findWindow(seedWindows(), bkk('2026-10-23', '13:10'))!;
  assert.equal(w.code, 'afternoon_in');
  assert.equal(computeLateMinutes(w, bkk('2026-10-23', '13:10')), 10);
  const result = recomputeGroupCounted([
    { id: 'first', scannedAt: bkk('2026-10-23', '13:10') },
    { id: 'dup', scannedAt: bkk('2026-10-23', '13:40') },
  ]);
  assert.equal(result.find((r) => r.id === 'dup')?.reason, 'duplicate_in_window');
});

test('15:00 -> no window, outside_window', () => {
  assert.equal(findWindow(seedWindows(), bkk('2026-10-23', '15:00')), null);
});

test('16:45 -> leave counted, early_leave_minutes 15', () => {
  const w = findWindow(seedWindows(), bkk('2026-10-23', '16:45'))!;
  assert.equal(w.code, 'leave');
  assert.equal(computeEarlyLeaveMinutes(w, bkk('2026-10-23', '16:45')), 15);
});

test('17:05 is a duplicate after 16:45; a standalone first leave scan at 17:05 is not early', () => {
  const dup = recomputeGroupCounted([
    { id: 'first', scannedAt: bkk('2026-10-23', '16:45') },
    { id: 'second', scannedAt: bkk('2026-10-23', '17:05') },
  ]);
  assert.equal(dup.find((r) => r.id === 'second')?.reason, 'duplicate_in_window');

  const w = findWindow(seedWindows(), bkk('2026-10-23', '17:05'))!;
  assert.equal(computeEarlyLeaveMinutes(w, bkk('2026-10-23', '17:05')), null);
});

test('23:30 -> outside_window', () => {
  assert.equal(findWindow(seedWindows(), bkk('2026-10-23', '23:30')), null);
});

test('01:30 on the 24th -> work date the 23rd, outside_window', () => {
  const scannedAt = bkk('2026-10-24', '01:30');
  assert.equal(computeWorkDate(scannedAt, seedWindows()), '2026-10-23');
  assert.equal(findWindow(seedWindows(), scannedAt), null);
});

test('02:00 on the 24th -> work date the 24th, morning_in', () => {
  const scannedAt = bkk('2026-10-24', '02:00');
  assert.equal(computeWorkDate(scannedAt, seedWindows()), '2026-10-24');
  assert.equal(findWindow(seedWindows(), scannedAt)?.code, 'morning_in');
});

test('flag: first scan of the day at 14:00 -> outside_window and flagged', () => {
  const rows = [{ id: 'only', scannedAt: bkk('2026-10-23', '14:00'), windowKind: findWindow(seedWindows(), bkk('2026-10-23', '14:00'))?.kind ?? null }];
  assert.deepEqual(computeFlagForWorkDate(rows), [{ id: 'only', flag: 'first_scan_not_in_entry_window' }]);
});

test('flag: first scan of the day at 12:10 (lunch) -> flagged', () => {
  const rows = [{ id: 'only', scannedAt: bkk('2026-10-23', '12:10'), windowKind: findWindow(seedWindows(), bkk('2026-10-23', '12:10'))?.kind ?? null }];
  assert.deepEqual(computeFlagForWorkDate(rows), [{ id: 'only', flag: 'first_scan_not_in_entry_window' }]);
});

test('flag: first scan of the day at 07:55 (morning_in) -> no flag', () => {
  const rows = [{ id: 'only', scannedAt: bkk('2026-10-23', '07:55'), windowKind: findWindow(seedWindows(), bkk('2026-10-23', '07:55'))?.kind ?? null }];
  assert.deepEqual(computeFlagForWorkDate(rows), [{ id: 'only', flag: null }]);
});

test('out of order: store 08:10 then 07:55 -> only 07:55 counted afterwards', () => {
  // Simulates the group as it exists AFTER both rows are stored (the late
  // arrival triggers a full recompute of the group, per rule 3) -- not two
  // separate calls, since recomputeGroupCounted always considers the whole
  // current group.
  const groupAfterBothStored = [
    { id: 'late-arrival-08:10', scannedAt: bkk('2026-10-23', '08:10') },
    { id: 'early-arrival-07:55', scannedAt: bkk('2026-10-23', '07:55') },
  ];
  const result = recomputeGroupCounted(groupAfterBothStored);
  assert.deepEqual(result.find((r) => r.id === 'early-arrival-07:55'), {
    id: 'early-arrival-07:55',
    counted: true,
    reason: null,
  });
  assert.deepEqual(result.find((r) => r.id === 'late-arrival-08:10'), {
    id: 'late-arrival-08:10',
    counted: false,
    reason: 'duplicate_in_window',
  });
});
