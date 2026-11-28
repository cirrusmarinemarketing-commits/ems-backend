"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const device_scan_rules_1 = require("./device-scan-rules");
// Seed windows from claude_prompt.txt §2.1, with an override hook for the
// "morning grace 5" cases.
function seedWindows(morningGrace = 0) {
    return [
        { code: 'morning_in', kind: 'in', fromMinutes: 120, untilMinutes: 720, referenceMinutes: 480, graceMinutes: morningGrace },
        { code: 'lunch_out', kind: 'lunch', fromMinutes: 720, untilMinutes: 750, referenceMinutes: null, graceMinutes: 0 },
        { code: 'afternoon_in', kind: 'in', fromMinutes: 750, untilMinutes: 810, referenceMinutes: 780, graceMinutes: morningGrace },
        { code: 'leave', kind: 'out', fromMinutes: 990, untilMinutes: 1380, referenceMinutes: 1020, graceMinutes: 0 },
    ];
}
function bkk(dateKey, hhmm) {
    const normalized = hhmm.length === 5 ? `${hhmm}:00` : hhmm;
    return new Date(`${dateKey}T${normalized}+07:00`);
}
(0, node_test_1.test)('07:55 -> morning_in, counted, no late', () => {
    const w = (0, device_scan_rules_1.findWindow)(seedWindows(), bkk('2026-10-23', '07:55'));
    strict_1.default.equal(w?.code, 'morning_in');
    strict_1.default.equal((0, device_scan_rules_1.computeLateMinutes)(w, bkk('2026-10-23', '07:55')), null);
});
(0, node_test_1.test)('08:00:30 -> morning_in, not late (truncated to the minute)', () => {
    const scannedAt = new Date('2026-10-23T08:00:30+07:00');
    const w = (0, device_scan_rules_1.findWindow)(seedWindows(), scannedAt);
    strict_1.default.equal(w?.code, 'morning_in');
    strict_1.default.equal((0, device_scan_rules_1.computeLateMinutes)(w, scannedAt), null);
});
(0, node_test_1.test)('08:10 as the first scan -> late_minutes 10', () => {
    const w = (0, device_scan_rules_1.findWindow)(seedWindows(), bkk('2026-10-23', '08:10'));
    strict_1.default.equal((0, device_scan_rules_1.computeLateMinutes)(w, bkk('2026-10-23', '08:10')), 10);
});
(0, node_test_1.test)('morning grace 5: 08:05 not late, 08:06 late_minutes 6', () => {
    const w = (0, device_scan_rules_1.findWindow)(seedWindows(5), bkk('2026-10-23', '08:05'));
    strict_1.default.equal((0, device_scan_rules_1.computeLateMinutes)(w, bkk('2026-10-23', '08:05')), null);
    strict_1.default.equal((0, device_scan_rules_1.computeLateMinutes)(w, bkk('2026-10-23', '08:06')), 6);
});
(0, node_test_1.test)('a second scan 08:20 in morning_in -> not counted, duplicate_in_window', () => {
    const first = { id: 'a', scannedAt: bkk('2026-10-23', '07:55') };
    const second = { id: 'b', scannedAt: bkk('2026-10-23', '08:20') };
    const result = (0, device_scan_rules_1.recomputeGroupCounted)([first, second]);
    strict_1.default.deepEqual(result.find((r) => r.id === 'a'), { id: 'a', counted: true, reason: null });
    strict_1.default.deepEqual(result.find((r) => r.id === 'b'), { id: 'b', counted: false, reason: 'duplicate_in_window' });
});
(0, node_test_1.test)('12:10 -> lunch_out counted, no lateness for lunch kind', () => {
    const w = (0, device_scan_rules_1.findWindow)(seedWindows(), bkk('2026-10-23', '12:10'));
    strict_1.default.equal(w.code, 'lunch_out');
    strict_1.default.equal((0, device_scan_rules_1.computeLateMinutes)(w, bkk('2026-10-23', '12:10')), null);
    strict_1.default.equal((0, device_scan_rules_1.computeEarlyLeaveMinutes)(w, bkk('2026-10-23', '12:10')), null);
});
(0, node_test_1.test)('12:40 -> afternoon_in counted, not late', () => {
    const w = (0, device_scan_rules_1.findWindow)(seedWindows(), bkk('2026-10-23', '12:40'));
    strict_1.default.equal(w.code, 'afternoon_in');
    strict_1.default.equal((0, device_scan_rules_1.computeLateMinutes)(w, bkk('2026-10-23', '12:40')), null);
});
(0, node_test_1.test)('first scan of the afternoon at 13:10 -> late_minutes 10 (13:40 is a duplicate)', () => {
    const w = (0, device_scan_rules_1.findWindow)(seedWindows(), bkk('2026-10-23', '13:10'));
    strict_1.default.equal(w.code, 'afternoon_in');
    strict_1.default.equal((0, device_scan_rules_1.computeLateMinutes)(w, bkk('2026-10-23', '13:10')), 10);
    const result = (0, device_scan_rules_1.recomputeGroupCounted)([
        { id: 'first', scannedAt: bkk('2026-10-23', '13:10') },
        { id: 'dup', scannedAt: bkk('2026-10-23', '13:40') },
    ]);
    strict_1.default.equal(result.find((r) => r.id === 'dup')?.reason, 'duplicate_in_window');
});
(0, node_test_1.test)('15:00 -> no window, outside_window', () => {
    strict_1.default.equal((0, device_scan_rules_1.findWindow)(seedWindows(), bkk('2026-10-23', '15:00')), null);
});
(0, node_test_1.test)('16:45 -> leave counted, early_leave_minutes 15', () => {
    const w = (0, device_scan_rules_1.findWindow)(seedWindows(), bkk('2026-10-23', '16:45'));
    strict_1.default.equal(w.code, 'leave');
    strict_1.default.equal((0, device_scan_rules_1.computeEarlyLeaveMinutes)(w, bkk('2026-10-23', '16:45')), 15);
});
(0, node_test_1.test)('17:05 is a duplicate after 16:45; a standalone first leave scan at 17:05 is not early', () => {
    const dup = (0, device_scan_rules_1.recomputeGroupCounted)([
        { id: 'first', scannedAt: bkk('2026-10-23', '16:45') },
        { id: 'second', scannedAt: bkk('2026-10-23', '17:05') },
    ]);
    strict_1.default.equal(dup.find((r) => r.id === 'second')?.reason, 'duplicate_in_window');
    const w = (0, device_scan_rules_1.findWindow)(seedWindows(), bkk('2026-10-23', '17:05'));
    strict_1.default.equal((0, device_scan_rules_1.computeEarlyLeaveMinutes)(w, bkk('2026-10-23', '17:05')), null);
});
(0, node_test_1.test)('23:30 -> outside_window', () => {
    strict_1.default.equal((0, device_scan_rules_1.findWindow)(seedWindows(), bkk('2026-10-23', '23:30')), null);
});
(0, node_test_1.test)('01:30 on the 24th -> work date the 23rd, outside_window', () => {
    const scannedAt = bkk('2026-10-24', '01:30');
    strict_1.default.equal((0, device_scan_rules_1.computeWorkDate)(scannedAt, seedWindows()), '2026-10-23');
    strict_1.default.equal((0, device_scan_rules_1.findWindow)(seedWindows(), scannedAt), null);
});
(0, node_test_1.test)('02:00 on the 24th -> work date the 24th, morning_in', () => {
    const scannedAt = bkk('2026-10-24', '02:00');
    strict_1.default.equal((0, device_scan_rules_1.computeWorkDate)(scannedAt, seedWindows()), '2026-10-24');
    strict_1.default.equal((0, device_scan_rules_1.findWindow)(seedWindows(), scannedAt)?.code, 'morning_in');
});
(0, node_test_1.test)('flag: first scan of the day at 14:00 -> outside_window and flagged', () => {
    const rows = [{ id: 'only', scannedAt: bkk('2026-10-23', '14:00'), windowKind: (0, device_scan_rules_1.findWindow)(seedWindows(), bkk('2026-10-23', '14:00'))?.kind ?? null }];
    strict_1.default.deepEqual((0, device_scan_rules_1.computeFlagForWorkDate)(rows), [{ id: 'only', flag: 'first_scan_not_in_entry_window' }]);
});
(0, node_test_1.test)('flag: first scan of the day at 12:10 (lunch) -> flagged', () => {
    const rows = [{ id: 'only', scannedAt: bkk('2026-10-23', '12:10'), windowKind: (0, device_scan_rules_1.findWindow)(seedWindows(), bkk('2026-10-23', '12:10'))?.kind ?? null }];
    strict_1.default.deepEqual((0, device_scan_rules_1.computeFlagForWorkDate)(rows), [{ id: 'only', flag: 'first_scan_not_in_entry_window' }]);
});
(0, node_test_1.test)('flag: first scan of the day at 07:55 (morning_in) -> no flag', () => {
    const rows = [{ id: 'only', scannedAt: bkk('2026-10-23', '07:55'), windowKind: (0, device_scan_rules_1.findWindow)(seedWindows(), bkk('2026-10-23', '07:55'))?.kind ?? null }];
    strict_1.default.deepEqual((0, device_scan_rules_1.computeFlagForWorkDate)(rows), [{ id: 'only', flag: null }]);
});
(0, node_test_1.test)('out of order: store 08:10 then 07:55 -> only 07:55 counted afterwards', () => {
    // Simulates the group as it exists AFTER both rows are stored (the late
    // arrival triggers a full recompute of the group, per rule 3) -- not two
    // separate calls, since recomputeGroupCounted always considers the whole
    // current group.
    const groupAfterBothStored = [
        { id: 'late-arrival-08:10', scannedAt: bkk('2026-10-23', '08:10') },
        { id: 'early-arrival-07:55', scannedAt: bkk('2026-10-23', '07:55') },
    ];
    const result = (0, device_scan_rules_1.recomputeGroupCounted)(groupAfterBothStored);
    strict_1.default.deepEqual(result.find((r) => r.id === 'early-arrival-07:55'), {
        id: 'early-arrival-07:55',
        counted: true,
        reason: null,
    });
    strict_1.default.deepEqual(result.find((r) => r.id === 'late-arrival-08:10'), {
        id: 'late-arrival-08:10',
        counted: false,
        reason: 'duplicate_in_window',
    });
});
