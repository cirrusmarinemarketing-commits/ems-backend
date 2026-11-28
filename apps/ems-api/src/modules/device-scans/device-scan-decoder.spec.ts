import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeMessageB, MESSAGE_B_LENGTH } from './device-scan-decoder';

const SAMPLE_1 =
  '33991001000000003400000001000000060110300000001000000000dffa0300eaa7573501008d13de01a8c0363831313831313131360000000000000000000000000000';
const SAMPLE_2 =
  '3399100100000000340000000100000006010f300000001000000000d1fa0300eaa7974d01008d13de01a8c0363831313831313131360000000000000000000000000000';
const SAMPLE_3 =
  '33991001000000003400000001000000060120300000001000000000e1cf2700eaa797a101008d13de01a8c0363831313831313131360000000000000000000000000000';

function assertCommon(decoded: ReturnType<typeof decodeMessageB>) {
  assert.ok(decoded);
  assert.equal(decoded!.machineNo, 1);
  assert.equal(decoded!.deviceId, '6811811116');
  assert.equal(decoded!.deviceIp, '192.168.1.222');
  assert.equal(decoded!.devicePort, 5005);
}

test('sample 1: user 260831, 2026-10-23 10:13:16', () => {
  const decoded = decodeMessageB(Buffer.from(SAMPLE_1, 'hex'));
  assertCommon(decoded);
  assert.equal(decoded!.deviceUserCode, 260831);
  assert.equal(decoded!.scannedAt.toISOString(), new Date('2026-10-23T10:13:16+07:00').toISOString());
});

test('sample 2: user 260817, 2026-10-23 12:19:15', () => {
  const decoded = decodeMessageB(Buffer.from(SAMPLE_2, 'hex'));
  assertCommon(decoded);
  assert.equal(decoded!.deviceUserCode, 260817);
  assert.equal(decoded!.scannedAt.toISOString(), new Date('2026-10-23T12:19:15+07:00').toISOString());
});

test('sample 3: user 2609121 (not 6 digits), 2026-10-23 12:40:32', () => {
  const decoded = decodeMessageB(Buffer.from(SAMPLE_3, 'hex'));
  assertCommon(decoded);
  assert.equal(decoded!.deviceUserCode, 2609121);
  assert.equal(decoded!.scannedAt.toISOString(), new Date('2026-10-23T12:40:32+07:00').toISOString());
});

test('rejects a message not starting with 33 99', () => {
  const buf = Buffer.from(SAMPLE_1, 'hex');
  buf[0] = 0x00;
  assert.equal(decodeMessageB(buf), null);
});

test('rejects a message shorter than 68 bytes', () => {
  const short = Buffer.from(SAMPLE_1, 'hex').subarray(0, MESSAGE_B_LENGTH - 1);
  assert.equal(decodeMessageB(short), null);
});

test('rejects a message whose length field is not 52', () => {
  const buf = Buffer.from(SAMPLE_1, 'hex');
  buf.writeUInt32LE(53, 0x08);
  assert.equal(decodeMessageB(buf), null);
});
