"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const device_scan_decoder_1 = require("./device-scan-decoder");
const SAMPLE_1 = '33991001000000003400000001000000060110300000001000000000dffa0300eaa7573501008d13de01a8c0363831313831313131360000000000000000000000000000';
const SAMPLE_2 = '3399100100000000340000000100000006010f300000001000000000d1fa0300eaa7974d01008d13de01a8c0363831313831313131360000000000000000000000000000';
const SAMPLE_3 = '33991001000000003400000001000000060120300000001000000000e1cf2700eaa797a101008d13de01a8c0363831313831313131360000000000000000000000000000';
function assertCommon(decoded) {
    strict_1.default.ok(decoded);
    strict_1.default.equal(decoded.machineNo, 1);
    strict_1.default.equal(decoded.deviceId, '6811811116');
    strict_1.default.equal(decoded.deviceIp, '192.168.1.222');
    strict_1.default.equal(decoded.devicePort, 5005);
}
(0, node_test_1.test)('sample 1: user 260831, 2026-10-23 10:13:16', () => {
    const decoded = (0, device_scan_decoder_1.decodeMessageB)(Buffer.from(SAMPLE_1, 'hex'));
    assertCommon(decoded);
    strict_1.default.equal(decoded.deviceUserCode, 260831);
    strict_1.default.equal(decoded.scannedAt.toISOString(), new Date('2026-10-23T10:13:16+07:00').toISOString());
});
(0, node_test_1.test)('sample 2: user 260817, 2026-10-23 12:19:15', () => {
    const decoded = (0, device_scan_decoder_1.decodeMessageB)(Buffer.from(SAMPLE_2, 'hex'));
    assertCommon(decoded);
    strict_1.default.equal(decoded.deviceUserCode, 260817);
    strict_1.default.equal(decoded.scannedAt.toISOString(), new Date('2026-10-23T12:19:15+07:00').toISOString());
});
(0, node_test_1.test)('sample 3: user 2609121 (not 6 digits), 2026-10-23 12:40:32', () => {
    const decoded = (0, device_scan_decoder_1.decodeMessageB)(Buffer.from(SAMPLE_3, 'hex'));
    assertCommon(decoded);
    strict_1.default.equal(decoded.deviceUserCode, 2609121);
    strict_1.default.equal(decoded.scannedAt.toISOString(), new Date('2026-10-23T12:40:32+07:00').toISOString());
});
(0, node_test_1.test)('rejects a message not starting with 33 99', () => {
    const buf = Buffer.from(SAMPLE_1, 'hex');
    buf[0] = 0x00;
    strict_1.default.equal((0, device_scan_decoder_1.decodeMessageB)(buf), null);
});
(0, node_test_1.test)('rejects a message shorter than 68 bytes', () => {
    const short = Buffer.from(SAMPLE_1, 'hex').subarray(0, device_scan_decoder_1.MESSAGE_B_LENGTH - 1);
    strict_1.default.equal((0, device_scan_decoder_1.decodeMessageB)(short), null);
});
(0, node_test_1.test)('rejects a message whose length field is not 52', () => {
    const buf = Buffer.from(SAMPLE_1, 'hex');
    buf.writeUInt32LE(53, 0x08);
    strict_1.default.equal((0, device_scan_decoder_1.decodeMessageB)(buf), null);
});
